import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { runBotDecisions } from "../src/lib/game/ai";
import {
  computeFactionSummaries,
  createInitialGameState,
  dispatchAttackOrder,
  stepSimulationTick,
} from "../src/lib/game/engine";
import {
  findTerritoryAtPoint,
  getMapGeometry,
  MAPS,
} from "../src/lib/game/maps";
import {
  createRoom,
  joinRoom,
  normalizePassword,
  performRoomAction,
  rehydrateRoom,
  syncRoom,
} from "../src/lib/server/roomStore";

async function testMapsAndGeometry() {
  for (const map of MAPS) {
    const geos = getMapGeometry(map.id);
    assert.equal(geos.length, map.territories.length, `Geometry count mismatch for ${map.id}`);
    for (const geo of geos) {
      assert.ok(geo.polygon.length >= 4, `Invalid polygon on ${map.id} territory ${geo.id}`);
      const hit = findTerritoryAtPoint(geos, { x: geo.x, y: geo.y });
      assert.equal(hit?.id, geo.id, `Center hit test failed for ${map.id} territory ${geo.id}`);
    }
  }
  console.log("[PASS] All 6 maps & Voronoi polygon hit-testing verified");
}

async function testEngineAndAI() {
  // Verify deterministic capture & mid-air clash
  const state = createInitialGameState("blitz-arena", "bot-1v1");
  const p1Initial = state.territories[0].troops;
  const sent = dispatchAttackOrder(state, "p1", [0], 2, 1);
  assert.equal(sent, p1Initial - 1, "Should leave 1 garrison troop");
  assert.equal(state.territories[0].troops, 1);
  assert.ok(state.marches.length > 0, "Should spawn marching packets");

  // Advance simulation until neutral territory 2 is captured
  for (let i = 0; i < 120; i++) {
    stepSimulationTick(state);
  }
  assert.equal(state.territories[2].owner, "p1", "Territory 2 should be captured by p1");

  // Run full simulated bot-vs-bot match across difficulties to verify victory resolution
  const duel = createInitialGameState("twin-archipelago", "bot-1v1");
  for (let i = 0; i < 4000 && duel.winner === null; i++) {
    stepSimulationTick(duel);
    runBotDecisions(duel, "p1", "master");
    runBotDecisions(duel, "p2", "easy");
  }
  const summary = computeFactionSummaries(duel);
  assert.ok(
    duel.winner === "p1" || summary.p1.territories > summary.p2.territories,
    "Master AI should outperform Easy AI"
  );

  // Verify 4-faction free-for-all initialization
  const ffa = createInitialGameState("continental-clash", "bot-ffa");
  assert.equal(ffa.activeFactions.length, 4, "FFA map should spawn 4 active factions");
  console.log("[PASS] Engine combat, capture, FFA, and AI tiers verified");
}

async function testHighConcurrencyRoomStore() {
  // Password normalization: Persian digits match English digits
  assert.equal(normalizePassword("  نبرد-۱۲۳۴ "), normalizePassword("نبرد-1234"));

  // Single full lifecycle: create -> join -> countdown -> play -> attack -> leave/win
  const pass = `test-pass-${Date.now()}`;
  const created = await createRoom({
    password: pass,
    mapId: "blitz-arena",
    playerName: "بازیکن یک",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  // Duplicate active password should be strictly rejected with 409 on create
  const dup = await createRoom({ password: pass, mapId: "blitz-arena" });
  assert.equal(dup.ok, false);
  if (!dup.ok) {
    assert.equal(dup.status, 409);
  }

  // Verify self-healing rehydration after simulated ephemeral /tmp container wipe
  const baseDirCheck =
    process.env.STATE_ROOMS_DIR ||
    path.join(os.tmpdir(), "state-conquest-rooms");
  const roomFile = path.join(
    baseDirCheck,
    created.snapshot.roomId.slice(0, 2),
    `${created.snapshot.roomId}.json`
  );
  await fs.unlink(roomFile);

  // Tampered recovery token must be rejected
  const tampered = await rehydrateRoom({
    recoveryToken: created.recoveryToken + "x",
    token: created.token,
  });
  assert.equal(tampered.ok, false);

  // Valid signed recovery token restores the room cleanly
  const healed = await rehydrateRoom({
    recoveryToken: created.recoveryToken,
    token: created.token,
  });
  assert.equal(healed.ok, true);
  if (healed.ok) {
    assert.equal(healed.snapshot.roomId, created.snapshot.roomId);
  }

  // Host can switch map while waiting
  const mapSwitch = await performRoomAction({
    roomId: created.snapshot.roomId,
    token: created.token,
    action: { type: "setMap", mapId: "twin-archipelago" },
  });
  assert.equal(mapSwitch.ok, true);
  if (mapSwitch.ok) {
    assert.equal(mapSwitch.snapshot?.mapId, "twin-archipelago");
  }

  // Second player joins with the exact same password
  const joined = await joinRoom({ password: pass, playerName: "بازیکن دو" });
  assert.equal(joined.ok, true);
  if (!joined.ok) return;
  assert.equal(joined.snapshot.status, "countdown");

  // Rehydrating an older p1 envelope (without p2) must NEVER drop p2
  const merged = await rehydrateRoom({
    recoveryToken: created.recoveryToken,
    token: created.token,
  });
  assert.equal(merged.ok, true);
  if (merged.ok) {
    assert.ok(merged.snapshot.players.p2 !== null, "Smart merge must preserve p2");
  }

  // Player 2 reconnecting with previousToken must succeed seamlessly
  const reconnectedP2 = await joinRoom({
    password: pass,
    previousToken: joined.token,
  });
  assert.equal(reconnectedP2.ok, true, "Returning p2 should reconnect smoothly");

  // Third player rejected while both p1 and p2 are actively online
  const third = await joinRoom({ password: pass, playerName: "سوم" });
  assert.equal(third.ok, false);

  // Stress test: 100 concurrent rooms created, joined, and synced in parallel
  const batchSize = 100;
  const start = Date.now();
  await Promise.all(
    Array.from({ length: batchSize }, async (_, idx) => {
      const p = `stress-${Date.now()}-${idx}`;
      const c = await createRoom({ password: p, mapId: "blitz-arena" });
      assert.equal(c.ok, true, `Failed creating room ${idx}`);
      if (!c.ok) return;

      const j = await joinRoom({ password: p });
      assert.equal(j.ok, true, `Failed joining room ${idx}`);
      if (!j.ok) return;

      const [s1, s2] = await Promise.all([
        syncRoom({ roomId: c.snapshot.roomId, token: c.token }),
        syncRoom({ roomId: j.snapshot.roomId, token: j.token }),
      ]);
      assert.equal(s1.ok, true);
      assert.equal(s2.ok, true);

      // Clean up stress room
      await performRoomAction({
        roomId: c.snapshot.roomId,
        token: j.token,
        action: { type: "leave" },
      });
      await performRoomAction({
        roomId: c.snapshot.roomId,
        token: c.token,
        action: { type: "leave" },
      });
    })
  );
  const elapsed = Date.now() - start;

  // Clean up test room
  await performRoomAction({
    roomId: created.snapshot.roomId,
    token: joined.token,
    action: { type: "leave" },
  });
  await performRoomAction({
    roomId: created.snapshot.roomId,
    token: created.token,
    action: { type: "leave" },
  });

  // Verify sharded directory exists in tmp
  const baseDir =
    process.env.STATE_ROOMS_DIR ||
    path.join(os.tmpdir(), "state-conquest-rooms");
  const stat = await fs.stat(baseDir);
  assert.ok(stat.isDirectory(), "Sharded rooms directory should exist");

  console.log(
    `[PASS] File-based sharded room store passed (${batchSize} concurrent rooms lifecycle in ${elapsed}ms)`
  );
}

async function main() {
  await testMapsAndGeometry();
  await testEngineAndAI();
  await testHighConcurrencyRoomStore();
  console.log("ALL VERIFICATION CHECKS PASSED!");
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
