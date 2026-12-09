import { getMapById, getMapGeometry } from "./maps";
import type {
  FactionId,
  GameEvent,
  GameMode,
  GameState,
  MarchPacket,
} from "./types";

/** Fixed simulation step rate: 20 ticks per second (50ms per tick) */
export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;

/** Base march speed in logical map units per second */
export const MARCH_SPEED_UNITS_PER_SEC = 310;

/** Maximum staggered wave packets created per single launch order */
const MAX_PACKETS_PER_LAUNCH = 6;
const PACKET_STAGGER_TICKS = 2;

export function createInitialGameState(
  mapId: string,
  mode: GameMode
): GameState {
  const map = getMapById(mapId);
  const useFfa = mode === "bot-ffa" && map.supportsFfa;

  const activeSet = new Set<Exclude<FactionId, "neutral">>();
  const territories = map.territories.map((bp) => {
    const owner = useFfa && bp.ffaOwner ? bp.ffaOwner : bp.initialOwner;
    let initialTroops = bp.initialTroops;
    if (useFfa && bp.ffaOwner && bp.ffaOwner !== "neutral") {
      initialTroops = 28;
    }
    if (owner !== "neutral") {
      activeSet.add(owner);
    }
    return {
      id: bp.id,
      owner,
      troops: initialTroops,
      regenAcc: 0,
      capturedAtTick: -100,
    };
  });

  const activeFactions = Array.from(activeSet);
  const stats = {
    p1: { sent: 0, captured: 0 },
    p2: { sent: 0, captured: 0 },
    p3: { sent: 0, captured: 0 },
    p4: { sent: 0, captured: 0 },
  };

  return {
    mapId: map.id,
    mode,
    tick: 0,
    nextPacketId: 1,
    territories,
    marches: [],
    activeFactions,
    winner: null,
    stats,
  };
}

/**
 * Clones a GameState cleanly for immutable or optimistic client updates.
 */
export function cloneGameState(state: GameState): GameState {
  return {
    mapId: state.mapId,
    mode: state.mode,
    tick: state.tick,
    nextPacketId: state.nextPacketId,
    winner: state.winner,
    activeFactions: [...state.activeFactions],
    territories: state.territories.map((t) => ({ ...t })),
    marches: state.marches.map((m) => ({ ...m })),
    stats: {
      p1: { ...state.stats.p1 },
      p2: { ...state.stats.p2 },
      p3: { ...state.stats.p3 },
      p4: { ...state.stats.p4 },
    },
  };
}

/**
 * Launches troop waves from one or multiple source territories toward a target.
 * Splits larger armies into staggered packets so gameplay feels fluid like State.io.
 */
export function dispatchAttackOrder(
  state: GameState,
  owner: Exclude<FactionId, "neutral">,
  fromIds: number[],
  toId: number,
  ratio: number = 1,
  events?: GameEvent[]
): number {
  if (state.winner !== null) return 0;

  const geometries = getMapGeometry(state.mapId);
  const targetGeo = geometries[toId];
  if (!targetGeo || toId < 0 || toId >= state.territories.length) return 0;

  const clampedRatio = Math.max(0.25, Math.min(1, ratio));
  const uniqueSources = Array.from(new Set(fromIds));
  let totalLaunched = 0;

  for (const fromId of uniqueSources) {
    if (fromId === toId) continue;
    const source = state.territories[fromId];
    const sourceGeo = geometries[fromId];
    if (!source || !sourceGeo || source.owner !== owner) continue;

    // Leave 1 garrison troop on standard launches so territories remain defended
    const available = source.troops - 1;
    if (available <= 0) continue;

    const sendCount = Math.max(1, Math.floor(available * clampedRatio));
    if (sendCount <= 0) continue;

    source.troops -= sendCount;
    totalLaunched += sendCount;
    state.stats[owner].sent += sendCount;

    const dist = Math.max(40, Math.hypot(targetGeo.x - sourceGeo.x, targetGeo.y - sourceGeo.y));
    const speedPerTick = MARCH_SPEED_UNITS_PER_SEC / TICK_RATE / dist;

    // Partition troops into staggered stream packets
    const packetCount = Math.min(
      MAX_PACKETS_PER_LAUNCH,
      Math.max(1, Math.ceil(sendCount / 6))
    );
    const basePerPacket = Math.floor(sendCount / packetCount);
    const remainder = sendCount % packetCount;

    for (let i = 0; i < packetCount; i++) {
      const troops = basePerPacket + (i < remainder ? 1 : 0);
      if (troops <= 0) continue;
      state.marches.push({
        id: state.nextPacketId++,
        fromId,
        toId,
        owner,
        troops,
        progress: 0,
        speedPerTick,
        delayTicks: i * PACKET_STAGGER_TICKS,
      });
    }

    if (events) {
      events.push({
        type: "launch",
        tick: state.tick,
        x: sourceGeo.x,
        y: sourceGeo.y,
        owner,
        targetId: toId,
        amount: sendCount,
      });
    }
  }

  return totalLaunched;
}

/**
 * Advances the deterministic simulation by exactly one fixed tick (50ms).
 * Mutates `state` in place for maximum performance and optionally appends visual events.
 */
export function stepSimulationTick(
  state: GameState,
  events?: GameEvent[]
): void {
  if (state.winner !== null) return;

  state.tick += 1;
  const geometries = getMapGeometry(state.mapId);

  // 1. Passive troop regeneration for owned territories below capacity
  for (let i = 0; i < state.territories.length; i++) {
    const territory = state.territories[i];
    if (territory.owner === "neutral") continue;

    const geo = geometries[i];
    if (territory.troops < geo.maxTroops) {
      territory.regenAcc += geo.regenPerSec / TICK_RATE;
      if (territory.regenAcc >= 1) {
        const gained = Math.floor(territory.regenAcc);
        territory.troops = Math.min(geo.maxTroops, territory.troops + gained);
        territory.regenAcc -= gained;
      }
    } else {
      territory.regenAcc = 0;
    }
  }

  // 2. Advance marching packets along their routes
  for (let i = 0; i < state.marches.length; i++) {
    const packet = state.marches[i];
    if (packet.delayTicks > 0) {
      packet.delayTicks -= 1;
    } else {
      packet.progress += packet.speedPerTick;
    }
  }

  // 3. Resolve mid-air clashes between opposing packets traveling on opposite paths (A->B vs B->A)
  for (let i = 0; i < state.marches.length; i++) {
    const a = state.marches[i];
    if (a.troops <= 0 || a.delayTicks > 0 || a.progress >= 1) continue;

    for (let j = i + 1; j < state.marches.length; j++) {
      const b = state.marches[j];
      if (b.troops <= 0 || b.delayTicks > 0 || b.progress >= 1) continue;
      if (a.owner === b.owner) continue;
      if (a.fromId === b.toId && a.toId === b.fromId) {
        // Packets meet when a.progress + b.progress >= 1.0
        if (a.progress + b.progress >= 0.96) {
          const canceled = Math.min(a.troops, b.troops);
          a.troops -= canceled;
          b.troops -= canceled;

          if (events) {
            const fromGeo = geometries[a.fromId];
            const toGeo = geometries[a.toId];
            const cx = fromGeo.x + (toGeo.x - fromGeo.x) * a.progress;
            const cy = fromGeo.y + (toGeo.y - fromGeo.y) * a.progress;
            events.push({
              type: "clash",
              tick: state.tick,
              x: cx,
              y: cy,
              owner: a.troops > b.troops ? a.owner : b.owner,
              amount: canceled,
            });
          }

          if (a.troops <= 0) break;
        }
      }
    }
  }

  // 4. Process arrivals at target territories
  const survivingMarches: MarchPacket[] = [];
  for (let i = 0; i < state.marches.length; i++) {
    const packet = state.marches[i];
    if (packet.troops <= 0) continue;

    if (packet.progress < 1) {
      survivingMarches.push(packet);
      continue;
    }

    const target = state.territories[packet.toId];
    const targetGeo = geometries[packet.toId];
    if (!target || !targetGeo) continue;

    if (target.owner === packet.owner) {
      target.troops += packet.troops;
      if (events) {
        events.push({
          type: "reinforce",
          tick: state.tick,
          x: targetGeo.x,
          y: targetGeo.y,
          owner: packet.owner,
          targetId: target.id,
          amount: packet.troops,
        });
      }
    } else {
      target.troops -= packet.troops;
      if (target.troops < 0) {
        target.owner = packet.owner;
        target.troops = Math.abs(target.troops);
        target.regenAcc = 0;
        target.capturedAtTick = state.tick;
        state.stats[packet.owner].captured += 1;

        if (events) {
          events.push({
            type: "capture",
            tick: state.tick,
            x: targetGeo.x,
            y: targetGeo.y,
            owner: packet.owner,
            targetId: target.id,
            amount: target.troops,
          });
        }
      } else if (events) {
        events.push({
          type: "clash",
          tick: state.tick,
          x: targetGeo.x,
          y: targetGeo.y,
          owner: packet.owner,
          targetId: target.id,
          amount: packet.troops,
        });
      }
    }
  }

  state.marches = survivingMarches;

  // 5. Evaluate victory condition (last non-neutral faction with territories or active troops)
  const alive = new Set<Exclude<FactionId, "neutral">>();
  for (const t of state.territories) {
    if (t.owner !== "neutral") alive.add(t.owner);
  }
  for (const m of state.marches) {
    if (m.troops > 0) alive.add(m.owner);
  }

  if (alive.size === 1) {
    state.winner = Array.from(alive)[0];
  } else if (alive.size === 0 && state.activeFactions.length > 0) {
    state.winner = state.activeFactions[0];
  }
}

export interface FactionSummary {
  territories: number;
  troops: number;
}

export function computeFactionSummaries(
  state: GameState
): Record<FactionId, FactionSummary> {
  const summary: Record<FactionId, FactionSummary> = {
    neutral: { territories: 0, troops: 0 },
    p1: { territories: 0, troops: 0 },
    p2: { territories: 0, troops: 0 },
    p3: { territories: 0, troops: 0 },
    p4: { territories: 0, troops: 0 },
  };

  for (const t of state.territories) {
    summary[t.owner].territories += 1;
    summary[t.owner].troops += t.troops;
  }
  for (const m of state.marches) {
    summary[m.owner].troops += m.troops;
  }

  return summary;
}
