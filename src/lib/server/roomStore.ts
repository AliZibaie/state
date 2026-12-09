import crypto from "crypto";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import {
  createInitialGameState,
  dispatchAttackOrder,
  stepSimulationTick,
  TICK_MS,
} from "@/lib/game/engine";
import { getMapById } from "@/lib/game/maps";
import type { PublicRoomSnapshot, RoomRecord } from "@/lib/game/types";

const BASE_ROOMS_DIR =
  process.env.STATE_ROOMS_DIR || path.join(os.tmpdir(), "state-conquest-rooms");

const WAITING_TTL_MS = 15 * 60 * 1000;
const PLAYING_TTL_MS = 10 * 60 * 1000;
const FINISHED_TTL_MS = 3 * 60 * 1000;
const ONLINE_HEARTBEAT_MS = 12_000;
const COUNTDOWN_DURATION_MS = 2000;
const MAX_CACHE_ENTRIES = 2000;
const CACHE_STAT_RECHECK_MS = 200;
const GC_INTERVAL_MS = 60_000;

const RECOVERY_SECRET = crypto
  .createHash("sha256")
  .update(
    `state-conquest-recovery-v1:${
      process.env.ROOM_SIGNING_SECRET ||
      process.env.VERCEL_PROJECT_ID ||
      "state-conquest-default-key"
    }`
  )
  .digest();

/**
 * Produces a compact HMAC-SHA256 signed recovery envelope of a RoomRecord.
 * Allows serverless containers with ephemeral /tmp storage to self-heal seamlessly
 * without ever kicking active players out of a match.
 */
export function signRoomRecovery(room: RoomRecord): string {
  const payload = Buffer.from(JSON.stringify(room), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", RECOVERY_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyRoomRecovery(envelope: string): RoomRecord | null {
  if (typeof envelope !== "string") return null;
  const dotIdx = envelope.indexOf(".");
  if (dotIdx <= 0) return null;
  const payload = envelope.slice(0, dotIdx);
  const sig = envelope.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expected = crypto
    .createHmac("sha256", RECOVERY_SECRET)
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as RoomRecord;
    if (!parsed || typeof parsed.roomId !== "string" || !parsed.players?.p1) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface CacheEntry {
  record: RoomRecord;
  mtimeMs: number;
  checkedAt: number;
}

// Persist singletons across Next.js dev hot reloads
const globalStore = globalThis as unknown as {
  __stateRoomCache?: Map<string, CacheEntry>;
  __stateRoomLocks?: Map<string, Promise<void>>;
  __stateLastGcAt?: number;
  __stateTmpSeq?: number;
};

const roomCache =
  globalStore.__stateRoomCache ??
  (globalStore.__stateRoomCache = new Map<string, CacheEntry>());
const roomLocks =
  globalStore.__stateRoomLocks ??
  (globalStore.__stateRoomLocks = new Map<string, Promise<void>>());

let lastGcAt = globalStore.__stateLastGcAt ?? 0;
let tmpSeq = globalStore.__stateTmpSeq ?? 0;

/**
 * Normalizes Persian/Arabic numerals and whitespace so players typing the same
 * code in different keyboard layouts reliably enter the same room.
 */
export function normalizePassword(raw: string): string {
  const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
  let out = raw.trim().replace(/\s+/g, " ");
  let normalized = "";
  for (const ch of out) {
    const pIdx = persianDigits.indexOf(ch);
    if (pIdx !== -1) {
      normalized += String(pIdx);
      continue;
    }
    const aIdx = arabicDigits.indexOf(ch);
    if (aIdx !== -1) {
      normalized += String(aIdx);
      continue;
    }
    normalized += ch;
  }
  out = normalized.toLowerCase();
  return out;
}

export function validatePassword(raw: string): { ok: boolean; error?: string; normalized?: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "رمز اتاق نامعتبر است." };
  }
  const normalized = normalizePassword(raw);
  if (normalized.length < 3) {
    return { ok: false, error: "رمز اتاق باید حداقل ۳ کاراکتر باشد." };
  }
  if (normalized.length > 48) {
    return { ok: false, error: "رمز اتاق نمی‌تواند بیشتر از ۴۸ کاراکتر باشد." };
  }
  return { ok: true, normalized };
}

export function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim().replace(/\s+/g, " ").slice(0, 20);
  return trimmed.length > 0 ? trimmed : fallback;
}

export function deriveRoomId(normalizedPassword: string): string {
  return crypto
    .createHash("sha256")
    .update(`state-conquest-room-v1:${normalizedPassword}`)
    .digest("hex")
    .slice(0, 32);
}

function getRoomFilePath(roomId: string): { shardDir: string; filePath: string } {
  const shard = roomId.slice(0, 2);
  const shardDir = path.join(BASE_ROOMS_DIR, shard);
  const filePath = path.join(shardDir, `${roomId}.json`);
  return { shardDir, filePath };
}

function isRoomExpired(record: RoomRecord, now: number): boolean {
  const age = now - record.updatedAt;
  if (record.status === "waiting") return age > WAITING_TTL_MS;
  if (record.status === "finished") return age > FINISHED_TTL_MS;
  return age > PLAYING_TTL_MS;
}

function setCacheEntry(roomId: string, record: RoomRecord, mtimeMs: number): void {
  if (roomCache.size >= MAX_CACHE_ENTRIES && !roomCache.has(roomId)) {
    const oldestKey = roomCache.keys().next().value;
    if (oldestKey) roomCache.delete(oldestKey);
  }
  // Refresh LRU insertion order
  roomCache.delete(roomId);
  roomCache.set(roomId, { record, mtimeMs, checkedAt: Date.now() });
}

/**
 * Serializes concurrent async operations targeting the same roomId.
 */
async function withRoomLock<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
  const prev = roomLocks.get(roomId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  roomLocks.set(roomId, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (roomLocks.get(roomId) === chained) {
      roomLocks.delete(roomId);
    }
  }
}

async function readRoomFromDisk(roomId: string): Promise<RoomRecord | null> {
  const now = Date.now();
  const cached = roomCache.get(roomId);
  const { filePath } = getRoomFilePath(roomId);

  if (cached && now - cached.checkedAt < CACHE_STAT_RECHECK_MS) {
    if (isRoomExpired(cached.record, now)) {
      await deleteRoomFile(roomId);
      return null;
    }
    return cached.record;
  }

  try {
    const stat = await fs.stat(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      cached.checkedAt = now;
      if (isRoomExpired(cached.record, now)) {
        await deleteRoomFile(roomId);
        return null;
      }
      return cached.record;
    }

    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as RoomRecord;
    if (isRoomExpired(parsed, now)) {
      await deleteRoomFile(roomId);
      return null;
    }
    setCacheEntry(roomId, parsed, stat.mtimeMs);
    return parsed;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      roomCache.delete(roomId);
      return null;
    }
    roomCache.delete(roomId);
    return null;
  }
}

/**
 * Atomically persists a room record to its sharded JSON file using temp-file + rename.
 * Includes a short retry loop to handle transient Windows file-lock errors cleanly.
 */
async function writeRoomToDisk(record: RoomRecord): Promise<void> {
  const { shardDir, filePath } = getRoomFilePath(record.roomId);
  await fs.mkdir(shardDir, { recursive: true });

  tmpSeq = (tmpSeq + 1) % 1_000_000;
  globalStore.__stateTmpSeq = tmpSeq;
  const tmpPath = `${filePath}.${process.pid}.${tmpSeq}.tmp`;
  const payload = JSON.stringify(record);

  await fs.writeFile(tmpPath, payload, "utf8");

  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await fs.rename(tmpPath, filePath);
      const stat = await fs.stat(filePath);
      setCacheEntry(record.roomId, record, stat.mtimeMs);
      return;
    } catch (err: unknown) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
        await new Promise((r) => setTimeout(r, 12 * (attempt + 1)));
        continue;
      }
      break;
    }
  }

  await fs.unlink(tmpPath).catch(() => {});
  throw lastErr;
}

async function deleteRoomFile(roomId: string): Promise<void> {
  roomCache.delete(roomId);
  const { filePath } = getRoomFilePath(roomId);
  await fs.unlink(filePath).catch(() => {});
}

/**
 * Opportunistic O(1) background garbage collector that cleans a few random shards
 * periodically so thousands of expired room files never accumulate on disk.
 */
function triggerOpportunisticGc(): void {
  const now = Date.now();
  if (now - lastGcAt < GC_INTERVAL_MS) return;
  lastGcAt = now;
  globalStore.__stateLastGcAt = now;

  // Sweep in-memory cache first
  for (const [id, entry] of roomCache.entries()) {
    if (isRoomExpired(entry.record, now)) {
      roomCache.delete(id);
    }
  }

  // Sweep 4 random shard directories asynchronously without blocking API latency
  void (async () => {
    for (let i = 0; i < 4; i++) {
      const shardHex = Math.floor(Math.random() * 256)
        .toString(16)
        .padStart(2, "0");
      const shardDir = path.join(BASE_ROOMS_DIR, shardHex);
      try {
        const files = await fs.readdir(shardDir);
        for (const file of files) {
          if (!file.endsWith(".json")) continue;
          const full = path.join(shardDir, file);
          try {
            const stat = await fs.stat(full);
            if (now - stat.mtimeMs > WAITING_TTL_MS) {
              await fs.unlink(full).catch(() => {});
            }
          } catch {
            // Ignore files removed concurrently
          }
        }
      } catch {
        // Shard directory does not exist yet
      }
    }
  })();
}

/**
 * Deterministically advances the room's authoritative simulation to `now`.
 * Returns true if the room state mutated and should be persisted.
 */
function advanceRoomState(room: RoomRecord, now: number): boolean {
  let changed = false;

  if (room.status === "countdown" && room.countdownEndsAt !== null) {
    if (now >= room.countdownEndsAt) {
      room.status = "playing";
      room.countdownEndsAt = null;
      room.lastTickAt = now;
      room.version += 1;
      room.updatedAt = now;
      changed = true;
    }
  }

  if (room.status === "playing") {
    const elapsedMs = Math.max(0, now - room.lastTickAt);
    const ticksToStep = Math.min(200, Math.floor(elapsedMs / TICK_MS));
    if (ticksToStep > 0) {
      for (let i = 0; i < ticksToStep; i++) {
        stepSimulationTick(room.game);
        if (room.game.winner !== null) {
          room.status = "finished";
          break;
        }
      }
      room.lastTickAt += ticksToStep * TICK_MS;
      room.version += 1;
      room.updatedAt = now;
      changed = true;
    }
  }

  return changed;
}

function buildPublicSnapshot(
  room: RoomRecord,
  youAre: "p1" | "p2",
  now: number
): PublicRoomSnapshot {
  const countdownRemainingMs =
    room.status === "countdown" && room.countdownEndsAt !== null
      ? Math.max(0, room.countdownEndsAt - now)
      : 0;

  return {
    roomId: room.roomId,
    mapId: room.mapId,
    status: room.status,
    version: room.version,
    serverNow: now,
    countdownRemainingMs,
    youAre,
    players: {
      p1: {
        name: room.players.p1.name,
        ready: room.players.p1.ready,
        online: now - room.players.p1.lastSeenAt < ONLINE_HEARTBEAT_MS,
      },
      p2: room.players.p2
        ? {
            name: room.players.p2.name,
            ready: room.players.p2.ready,
            online: now - room.players.p2.lastSeenAt < ONLINE_HEARTBEAT_MS,
          }
        : null,
    },
    game: room.game,
  };
}

function resolvePlayerRole(
  room: RoomRecord,
  token: string
): "p1" | "p2" | null {
  if (room.players.p1.token === token) return "p1";
  if (room.players.p2 && room.players.p2.token === token) return "p2";
  return null;
}

export async function createRoom(params: {
  password: string;
  mapId?: string;
  playerName?: string;
}): Promise<
  | { ok: true; token: string; snapshot: PublicRoomSnapshot; recoveryToken: string }
  | { ok: false; status: number; error: string; code?: string }
> {
  triggerOpportunisticGc();

  const check = validatePassword(params.password);
  if (!check.ok || !check.normalized) {
    return { ok: false, status: 400, error: check.error ?? "رمز نامعتبر است." };
  }

  const roomId = deriveRoomId(check.normalized);
  const map = getMapById(params.mapId ?? "crimson-strait");
  const playerName = sanitizePlayerName(params.playerName, "فرمانده ۱");

  return withRoomLock(roomId, async () => {
    const now = Date.now();
    const existing = await readRoomFromDisk(roomId);

    // Strictly prevent overwriting any existing non-expired room with the same password
    if (existing) {
      advanceRoomState(existing, now);
      return {
        ok: false,
        status: 409,
        code: "ROOM_EXISTS",
        error:
          "اتاقی با این رمز هم‌اکنون فعال است و نمی‌تواند دوباره ساخته شود. رمز دیگری انتخاب کنید یا از «ورود با رمز دوست» وارد شوید.",
      };
    }

    const token = crypto.randomBytes(16).toString("hex");
    const game = createInitialGameState(map.id, "online-2p");

    const record: RoomRecord = {
      roomId,
      mapId: map.id,
      status: "waiting",
      createdAt: now,
      updatedAt: now,
      lastTickAt: now,
      countdownEndsAt: null,
      version: 1,
      players: {
        p1: {
          token,
          name: playerName,
          ready: true,
          lastSeenAt: now,
        },
        p2: null,
      },
      game,
    };

    await writeRoomToDisk(record);
    return {
      ok: true,
      token,
      snapshot: buildPublicSnapshot(record, "p1", now),
      recoveryToken: signRoomRecovery(record),
    };
  });
}

export async function joinRoom(params: {
  password: string;
  playerName?: string;
  previousToken?: string;
  recoveryToken?: string;
}): Promise<
  | { ok: true; token: string; snapshot: PublicRoomSnapshot; recoveryToken: string }
  | { ok: false; status: number; error: string }
> {
  triggerOpportunisticGc();

  const check = validatePassword(params.password);
  if (!check.ok || !check.normalized) {
    return { ok: false, status: 400, error: check.error ?? "رمز نامعتبر است." };
  }

  const roomId = deriveRoomId(check.normalized);
  const playerName = sanitizePlayerName(params.playerName, "فرمانده ۲");

  return withRoomLock(roomId, async () => {
    const now = Date.now();
    let room = await readRoomFromDisk(roomId);

    // Allow a returning player to restore the room if their verified recovery envelope matches
    if (!room && params.recoveryToken) {
      const verified = verifyRoomRecovery(params.recoveryToken);
      if (verified && verified.roomId === roomId) {
        room = verified;
      }
    }

    if (!room) {
      return {
        ok: false,
        status: 404,
        error: "اتاقی با این رمز پیدا نشد. ابتدا اتاق بسازید یا رمز را بررسی کنید.",
      };
    }

    advanceRoomState(room, now);

    // 1. Instant seamless reconnect if this player already owns seat p1 or p2
    if (params.previousToken) {
      if (room.players.p1.token === params.previousToken) {
        room.players.p1.lastSeenAt = now;
        room.updatedAt = now;
        await writeRoomToDisk(room);
        return {
          ok: true,
          token: room.players.p1.token,
          snapshot: buildPublicSnapshot(room, "p1", now),
          recoveryToken: signRoomRecovery(room),
        };
      }
      if (room.players.p2 && room.players.p2.token === params.previousToken) {
        room.players.p2.lastSeenAt = now;
        room.updatedAt = now;
        await writeRoomToDisk(room);
        return {
          ok: true,
          token: room.players.p2.token,
          snapshot: buildPublicSnapshot(room, "p2", now),
          recoveryToken: signRoomRecovery(room),
        };
      }
    }

    // 2. Block a 3rd player only if p2 is actively connected right now
    if (room.players.p2 !== null) {
      const p2Active = now - room.players.p2.lastSeenAt < 10_000;
      if (p2Active) {
        return {
          ok: false,
          status: 409,
          error: "ظرفیت این اتاق تکمیل است (۲ از ۲ بازیکن فعال).",
        };
      }
      // p2 disconnected >10s ago: allow reclaiming the p2 seat cleanly
      const reclaimToken = crypto.randomBytes(16).toString("hex");
      room.players.p2 = {
        token: reclaimToken,
        name: playerName,
        ready: true,
        lastSeenAt: now,
      };
      room.updatedAt = now;
      room.version += 1;
      await writeRoomToDisk(room);
      return {
        ok: true,
        token: reclaimToken,
        snapshot: buildPublicSnapshot(room, "p2", now),
        recoveryToken: signRoomRecovery(room),
      };
    }

    const token = crypto.randomBytes(16).toString("hex");
    room.players.p2 = {
      token,
      name: playerName,
      ready: true,
      lastSeenAt: now,
    };

    // Start short countdown automatically once both players are ready
    if (room.players.p1.ready && room.players.p2.ready && room.status === "waiting") {
      room.status = "countdown";
      room.countdownEndsAt = now + COUNTDOWN_DURATION_MS;
    }

    room.updatedAt = now;
    room.version += 1;

    await writeRoomToDisk(room);
    return {
      ok: true,
      token,
      snapshot: buildPublicSnapshot(room, "p2", now),
      recoveryToken: signRoomRecovery(room),
    };
  });
}

export async function syncRoom(params: {
  roomId: string;
  token: string;
}): Promise<
  | { ok: true; snapshot: PublicRoomSnapshot; recoveryToken: string }
  | { ok: false; status: number; error: string }
> {
  if (!params.roomId || !params.token) {
    return { ok: false, status: 400, error: "اطلاعات نشست ناقص است." };
  }

  return withRoomLock(params.roomId, async () => {
    const now = Date.now();
    const room = await readRoomFromDisk(params.roomId);
    if (!room) {
      return { ok: false, status: 404, error: "اتاق روی این نمونه پیدا نشد." };
    }

    const role = resolvePlayerRole(room, params.token);
    if (!role) {
      return { ok: false, status: 403, error: "دسترسی به این اتاق مجاز نیست." };
    }

    const player = role === "p1" ? room.players.p1 : room.players.p2!;
    const shouldUpdateHeartbeat = now - player.lastSeenAt >= 1500;
    if (shouldUpdateHeartbeat) {
      player.lastSeenAt = now;
      room.updatedAt = now;
    }

    const mutated = advanceRoomState(room, now);
    if (mutated || shouldUpdateHeartbeat) {
      await writeRoomToDisk(room);
    }

    return {
      ok: true,
      snapshot: buildPublicSnapshot(room, role, now),
      recoveryToken: signRoomRecovery(room),
    };
  });
}

/**
 * Self-heals an ephemeral serverless container by restoring a verified signed room
 * record if the local /tmp directory was recycled or routed to a cold instance.
 */
export async function rehydrateRoom(params: {
  recoveryToken: string;
  token: string;
}): Promise<
  | { ok: true; snapshot: PublicRoomSnapshot; recoveryToken: string }
  | { ok: false; status: number; error: string }
> {
  const verified = verifyRoomRecovery(params.recoveryToken);
  if (!verified) {
    return { ok: false, status: 400, error: "اطلاعات بازیابی اتاق نامعتبر است." };
  }

  const verifiedRole = resolvePlayerRole(verified, params.token);
  if (!verifiedRole) {
    return { ok: false, status: 403, error: "دسترسی به این اتاق مجاز نیست." };
  }

  return withRoomLock(verified.roomId, async () => {
    const now = Date.now();
    const existing = await readRoomFromDisk(verified.roomId);

    // Non-destructive merge: choose the fresher state and NEVER drop p2
    let active: RoomRecord;
    if (existing) {
      const existingNewer =
        existing.version > verified.version ||
        (existing.version === verified.version &&
          existing.game.tick >= verified.game.tick);
      active = existingNewer ? existing : verified;
      const other = existingNewer ? verified : existing;

      if (!active.players.p2 && other.players.p2) {
        active.players.p2 = other.players.p2;
        if (active.status === "waiting" && active.players.p1.ready && active.players.p2.ready) {
          active.status =
            other.status === "playing" ? "playing" : "countdown";
          active.countdownEndsAt =
            active.status === "countdown"
              ? other.countdownEndsAt ?? now + COUNTDOWN_DURATION_MS
              : null;
        }
        active.version += 1;
      }
    } else {
      active = verified;
    }

    const role = resolvePlayerRole(active, params.token) ?? verifiedRole;
    const player = role === "p1" ? active.players.p1 : active.players.p2;
    if (player) {
      player.lastSeenAt = now;
    }
    active.updatedAt = now;
    advanceRoomState(active, now);
    await writeRoomToDisk(active);

    return {
      ok: true,
      snapshot: buildPublicSnapshot(active, role, now),
      recoveryToken: signRoomRecovery(active),
    };
  });
}

export type RoomActionPayload =
  | { type: "attack"; fromIds: number[]; toId: number; ratio?: number }
  | { type: "setMap"; mapId: string }
  | { type: "ready"; ready: boolean }
  | { type: "rematch"; mapId?: string }
  | { type: "leave" };

export async function performRoomAction(params: {
  roomId: string;
  token: string;
  action: RoomActionPayload;
  recoveryToken?: string;
}): Promise<
  | { ok: true; snapshot: PublicRoomSnapshot | null; recoveryToken?: string }
  | { ok: false; status: number; error: string }
> {
  if (!params.roomId || !params.token || !params.action) {
    return { ok: false, status: 400, error: "درخواست نامعتبر است." };
  }

  return withRoomLock(params.roomId, async () => {
    const now = Date.now();
    let room = await readRoomFromDisk(params.roomId);

    // Auto-rehydrate from verified signed envelope if this container lost /tmp
    if (!room && params.recoveryToken && params.action.type !== "leave") {
      const verified = verifyRoomRecovery(params.recoveryToken);
      if (verified && verified.roomId === params.roomId) {
        room = verified;
      }
    }

    if (!room) {
      return { ok: false, status: 404, error: "اتاق دیگر وجود ندارد." };
    }

    const role = resolvePlayerRole(room, params.token);
    if (!role) {
      return { ok: false, status: 403, error: "دسترسی غیرمجاز است." };
    }

    const player = role === "p1" ? room.players.p1 : room.players.p2!;
    player.lastSeenAt = now;
    advanceRoomState(room, now);

    const { action } = params;

    if (action.type === "attack") {
      if (room.status === "playing") {
        const fromIds = Array.isArray(action.fromIds)
          ? action.fromIds.filter((n) => Number.isInteger(n))
          : [];
        const toId = Number.isInteger(action.toId) ? action.toId : -1;
        const ratio =
          typeof action.ratio === "number" && Number.isFinite(action.ratio)
            ? action.ratio
            : 1;
        const launched = dispatchAttackOrder(
          room.game,
          role,
          fromIds,
          toId,
          ratio
        );
        if (launched > 0) {
          room.version += 1;
          room.updatedAt = now;
        }
      }
      await writeRoomToDisk(room);
      return {
        ok: true,
        snapshot: buildPublicSnapshot(room, role, now),
        recoveryToken: signRoomRecovery(room),
      };
    }

    if (action.type === "setMap") {
      if (role !== "p1" || (room.status !== "waiting" && room.status !== "finished")) {
        return {
          ok: false,
          status: 400,
          error: "تغییر نقشه فقط توسط سازنده اتاق و قبل از شروع ممکن است.",
        };
      }
      const nextMap = getMapById(action.mapId);
      room.mapId = nextMap.id;
      room.game = createInitialGameState(nextMap.id, "online-2p");
      room.version += 1;
      room.updatedAt = now;
      await writeRoomToDisk(room);
      return {
        ok: true,
        snapshot: buildPublicSnapshot(room, role, now),
        recoveryToken: signRoomRecovery(room),
      };
    }

    if (action.type === "ready") {
      if (room.status === "waiting" || room.status === "countdown") {
        player.ready = Boolean(action.ready);
        if (room.players.p1.ready && room.players.p2?.ready) {
          if (room.status === "waiting") {
            room.status = "countdown";
            room.countdownEndsAt = now + COUNTDOWN_DURATION_MS;
          }
        } else if (room.status === "countdown") {
          room.status = "waiting";
          room.countdownEndsAt = null;
        }
        room.version += 1;
        room.updatedAt = now;
        await writeRoomToDisk(room);
      }
      return {
        ok: true,
        snapshot: buildPublicSnapshot(room, role, now),
        recoveryToken: signRoomRecovery(room),
      };
    }

    if (action.type === "rematch") {
      if (room.status === "finished" && room.players.p2 !== null) {
        const nextMap = action.mapId ? getMapById(action.mapId) : getMapById(room.mapId);
        room.mapId = nextMap.id;
        room.game = createInitialGameState(nextMap.id, "online-2p");
        room.status = "countdown";
        room.countdownEndsAt = now + COUNTDOWN_DURATION_MS;
        room.lastTickAt = now;
        room.players.p1.ready = true;
        room.players.p2.ready = true;
        room.version += 1;
        room.updatedAt = now;
        await writeRoomToDisk(room);
      }
      return {
        ok: true,
        snapshot: buildPublicSnapshot(room, role, now),
        recoveryToken: signRoomRecovery(room),
      };
    }

    if (action.type === "leave") {
      if (role === "p1") {
        if (room.players.p2 && room.status === "playing") {
          room.game.winner = "p2";
          room.status = "finished";
          room.players.p1.lastSeenAt = 0;
          room.version += 1;
          room.updatedAt = now;
          await writeRoomToDisk(room);
        } else if (room.players.p2 && room.status === "waiting") {
          room.players.p1 = room.players.p2;
          room.players.p2 = null;
          room.status = "waiting";
          room.countdownEndsAt = null;
          room.version += 1;
          room.updatedAt = now;
          await writeRoomToDisk(room);
        } else {
          await deleteRoomFile(room.roomId);
        }
      } else {
        if (room.status === "playing") {
          room.game.winner = "p1";
          room.status = "finished";
          room.players.p2 = null;
          room.version += 1;
          room.updatedAt = now;
          await writeRoomToDisk(room);
        } else {
          room.players.p2 = null;
          room.status = "waiting";
          room.countdownEndsAt = null;
          room.version += 1;
          room.updatedAt = now;
          await writeRoomToDisk(room);
        }
      }
      return { ok: true, snapshot: null };
    }

    return { ok: false, status: 400, error: "عملیات ناشناخته است." };
  });
}

export function getStoreDiagnostics(): {
  storageDir: string;
  cachedRooms: number;
  activeLocks: number;
} {
  return {
    storageDir: BASE_ROOMS_DIR,
    cachedRooms: roomCache.size,
    activeLocks: roomLocks.size,
  };
}
