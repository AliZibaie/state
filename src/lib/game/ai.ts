import { dispatchAttackOrder, MARCH_SPEED_UNITS_PER_SEC } from "./engine";
import { getMapGeometry } from "./maps";
import type {
  AIDifficulty,
  FactionId,
  GameEvent,
  GameState,
} from "./types";

interface DifficultyProfile {
  /** Number of ticks between AI decision evaluations */
  decisionIntervalTicks: number;
  /** Minimum surplus troops before launching an expansion */
  minSendTroops: number;
  /** Chance to make a suboptimal exploratory move on lower tiers */
  mistakeRate: number;
  /** Whether AI coordinates multi-territory synchronized strikes */
  allowMultiAttack: boolean;
  /** Whether AI intercepts incoming threats by reinforcing threatened states */
  defendIncoming: boolean;
  /** Preferred ratio of troops to send */
  sendRatio: number;
}

const DIFFICULTY_PROFILES: Record<AIDifficulty, DifficultyProfile> = {
  easy: {
    decisionIntervalTicks: 26,
    minSendTroops: 13,
    mistakeRate: 0.35,
    allowMultiAttack: false,
    defendIncoming: false,
    sendRatio: 0.55,
  },
  medium: {
    decisionIntervalTicks: 16,
    minSendTroops: 9,
    mistakeRate: 0.12,
    allowMultiAttack: false,
    defendIncoming: true,
    sendRatio: 0.75,
  },
  hard: {
    decisionIntervalTicks: 10,
    minSendTroops: 7,
    mistakeRate: 0.03,
    allowMultiAttack: true,
    defendIncoming: true,
    sendRatio: 0.85,
  },
  master: {
    decisionIntervalTicks: 6,
    minSendTroops: 6,
    mistakeRate: 0,
    allowMultiAttack: true,
    defendIncoming: true,
    sendRatio: 0.92,
  },
};

export function runBotDecisions(
  state: GameState,
  botFaction: Exclude<FactionId, "neutral">,
  difficulty: AIDifficulty,
  events?: GameEvent[]
): void {
  if (state.winner !== null) return;

  const profile = DIFFICULTY_PROFILES[difficulty];
  // Offset ticks per faction so multi-bot games feel natural and staggered
  const factionOffset =
    botFaction === "p2" ? 0 : botFaction === "p3" ? 4 : 7;

  if ((state.tick + factionOffset) % profile.decisionIntervalTicks !== 0) {
    return;
  }

  const geometries = getMapGeometry(state.mapId);
  const owned = state.territories.filter((t) => t.owner === botFaction);
  if (owned.length === 0) return;

  // Estimate incoming hostile & friendly troops per territory
  const incomingEnemy = new Map<number, number>();
  const incomingFriendly = new Map<number, number>();

  for (const m of state.marches) {
    if (m.owner === botFaction) {
      incomingFriendly.set(
        m.toId,
        (incomingFriendly.get(m.toId) ?? 0) + m.troops
      );
    } else {
      incomingEnemy.set(m.toId, (incomingEnemy.get(m.toId) ?? 0) + m.troops);
    }
  }

  // 1. Urgent defense: reinforce friendly territories under lethal incoming attack
  if (profile.defendIncoming) {
    for (const mine of owned) {
      const threat = incomingEnemy.get(mine.id) ?? 0;
      const help = incomingFriendly.get(mine.id) ?? 0;
      const deficit = threat - (mine.troops + help);
      if (deficit >= 2) {
        const mineGeo = geometries[mine.id];
        const helpers = owned
          .filter(
            (s) =>
              s.id !== mine.id &&
              (incomingEnemy.get(s.id) ?? 0) < s.troops * 0.4 &&
              s.troops >= profile.minSendTroops
          )
          .sort((a, b) => {
            const da = Math.hypot(
              geometries[a.id].x - mineGeo.x,
              geometries[a.id].y - mineGeo.y
            );
            const db = Math.hypot(
              geometries[b.id].x - mineGeo.x,
              geometries[b.id].y - mineGeo.y
            );
            return da - db;
          });

        if (helpers.length > 0) {
          const sender = helpers[0];
          dispatchAttackOrder(
            state,
            botFaction,
            [sender.id],
            mine.id,
            Math.min(0.85, Math.max(0.5, (deficit + 6) / sender.troops)),
            events
          );
          return;
        }
      }
    }
  }

  // 2. Score all possible attacks across non-owned targets
  const targets = state.territories.filter((t) => t.owner !== botFaction);
  if (targets.length === 0) return;

  // On easy difficulty, occasionally pick a random attack from a strong territory
  if (profile.mistakeRate > 0 && Math.random() < profile.mistakeRate) {
    const readySources = owned.filter((s) => s.troops >= profile.minSendTroops);
    if (readySources.length > 0) {
      const src = readySources[Math.floor(Math.random() * readySources.length)];
      const dst = targets[Math.floor(Math.random() * targets.length)];
      dispatchAttackOrder(
        state,
        botFaction,
        [src.id],
        dst.id,
        profile.sendRatio,
        events
      );
    }
    return;
  }

  // Evaluate coordinated multi-source or single-source strikes
  let bestScore = -Infinity;
  let bestSources: number[] = [];
  let bestTargetId = -1;
  let bestRatio = profile.sendRatio;

  for (const target of targets) {
    const targetGeo = geometries[target.id];
    const alreadySent = incomingFriendly.get(target.id) ?? 0;
    const enemyInbound = incomingEnemy.get(target.id) ?? 0;

    // Effective garrison needed to capture
    const kindValue =
      targetGeo.kind === "capital" ? 28 : targetGeo.kind === "fortress" ? 18 : 10;

    // Sort candidate friendly sources by distance and troop readiness
    const candidates = owned
      .filter((s) => {
        const localThreat = incomingEnemy.get(s.id) ?? 0;
        const safeSurplus = s.troops - localThreat - 2;
        return safeSurplus >= profile.minSendTroops;
      })
      .map((s) => {
        const sGeo = geometries[s.id];
        const dist = Math.hypot(targetGeo.x - sGeo.x, targetGeo.y - sGeo.y);
        const travelSec = dist / MARCH_SPEED_UNITS_PER_SEC;
        const projectedDefense =
          target.owner === "neutral"
            ? target.troops
            : target.troops + targetGeo.regenPerSec * travelSec + enemyInbound;
        return { s, dist, projectedDefense };
      })
      .sort((a, b) => a.dist - b.dist);

    if (candidates.length === 0) continue;

    // Single-source best check
    const first = candidates[0];
    const sendable = Math.floor((first.s.troops - 1) * profile.sendRatio);
    const effectiveNeeded = first.projectedDefense - alreadySent + 2;

    if (sendable >= effectiveNeeded) {
      const ownerBonus = target.owner === "neutral" ? 14 : 22;
      const overflowBonus =
        first.s.troops >= geometries[first.s.id].maxTroops * 0.85 ? 24 : 0;
      const score =
        kindValue +
        ownerBonus +
        overflowBonus +
        (sendable - effectiveNeeded) * 0.4 -
        first.dist * 0.085 -
        first.projectedDefense * 0.45;

      if (score > bestScore) {
        bestScore = score;
        bestSources = [first.s.id];
        bestTargetId = target.id;
        bestRatio =
          difficulty === "master"
            ? Math.min(1, Math.max(0.55, (effectiveNeeded + 4) / first.s.troops))
            : profile.sendRatio;
      }
    } else if (profile.allowMultiAttack && candidates.length >= 2) {
      // Try combining up to 3 nearby territories for a decisive strike
      const group = candidates.slice(0, 3);
      let combinedSend = 0;
      let maxDist = 0;
      const groupIds: number[] = [];

      for (const item of group) {
        combinedSend += Math.floor((item.s.troops - 1) * profile.sendRatio);
        maxDist = Math.max(maxDist, item.dist);
        groupIds.push(item.s.id);
        if (combinedSend >= item.projectedDefense - alreadySent + 3) {
          const score =
            kindValue +
            (target.owner === "neutral" ? 10 : 26) -
            maxDist * 0.09 -
            item.projectedDefense * 0.35;
          if (score > bestScore) {
            bestScore = score;
            bestSources = [...groupIds];
            bestTargetId = target.id;
            bestRatio = profile.sendRatio;
          }
          break;
        }
      }
    }
  }

  if (bestTargetId !== -1 && bestSources.length > 0) {
    dispatchAttackOrder(
      state,
      botFaction,
      bestSources,
      bestTargetId,
      bestRatio,
      events
    );
    return;
  }

  // 3. Rear-line supply forwarding: push troops from capped backline territories to frontlines
  const cappedRear = owned.find(
    (s) => s.troops >= geometries[s.id].maxTroops * 0.82
  );
  if (cappedRear && owned.length > 1) {
    // Pick friendly territory closest to any enemy
    const enemies = state.territories.filter(
      (t) => t.owner !== botFaction && t.owner !== "neutral"
    );
    if (enemies.length > 0) {
      let bestFront: number | null = null;
      let bestFrontDist = Infinity;
      for (const ally of owned) {
        if (ally.id === cappedRear.id) continue;
        const aGeo = geometries[ally.id];
        let minEnemyDist = Infinity;
        for (const e of enemies) {
          const d = Math.hypot(
            aGeo.x - geometries[e.id].x,
            aGeo.y - geometries[e.id].y
          );
          if (d < minEnemyDist) minEnemyDist = d;
        }
        if (minEnemyDist < bestFrontDist) {
          bestFrontDist = minEnemyDist;
          bestFront = ally.id;
        }
      }

      if (bestFront !== null) {
        dispatchAttackOrder(
          state,
          botFaction,
          [cappedRear.id],
          bestFront,
          0.7,
          events
        );
      }
    }
  }
}
