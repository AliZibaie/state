export type FactionId = "neutral" | "p1" | "p2" | "p3" | "p4";

export type TerritoryKind = "standard" | "fortress" | "capital";

export type AIDifficulty = "easy" | "medium" | "hard" | "master";

export type GameSpeed = 1 | 1.5 | 2;

export type GameMode = "bot-1v1" | "bot-ffa" | "online-2p";

export type RoomStatus = "waiting" | "countdown" | "playing" | "finished";

export interface Point {
  x: number;
  y: number;
}

export interface TerritoryBlueprint {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: TerritoryKind;
  initialOwner: FactionId;
  /** Optional owner used in 4-faction free-for-all mode; falls back to initialOwner */
  ffaOwner?: FactionId;
  initialTroops: number;
}

export interface MapDefinition {
  id: string;
  nameFa: string;
  subtitleFa: string;
  difficultyTagFa: string;
  supportsFfa: boolean;
  width: number;
  height: number;
  territories: TerritoryBlueprint[];
}

export interface TerritoryGeometry {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: TerritoryKind;
  polygon: Point[];
  maxTroops: number;
  regenPerSec: number;
}

export interface TerritoryState {
  id: number;
  owner: FactionId;
  troops: number;
  /** Fractional accumulator for smooth troop regeneration */
  regenAcc: number;
  /** Last tick when this territory was captured (for ripple animation) */
  capturedAtTick: number;
}

export interface MarchPacket {
  id: number;
  fromId: number;
  toId: number;
  owner: Exclude<FactionId, "neutral">;
  troops: number;
  /** Progress along route from 0.0 to 1.0 */
  progress: number;
  /** Progress increment per simulation tick */
  speedPerTick: number;
  /** Remaining ticks before packet leaves source territory */
  delayTicks: number;
}

export interface FactionStats {
  sent: number;
  captured: number;
}

export interface GameEvent {
  type: "capture" | "clash" | "reinforce" | "launch";
  tick: number;
  x: number;
  y: number;
  owner: FactionId;
  targetId?: number;
  amount?: number;
}

export interface GameState {
  mapId: string;
  mode: GameMode;
  tick: number;
  nextPacketId: number;
  territories: TerritoryState[];
  marches: MarchPacket[];
  activeFactions: Exclude<FactionId, "neutral">[];
  winner: Exclude<FactionId, "neutral"> | null;
  stats: Record<Exclude<FactionId, "neutral">, FactionStats>;
}

export interface RoomPlayerInfo {
  token: string;
  name: string;
  ready: boolean;
  lastSeenAt: number;
}

export interface RoomRecord {
  roomId: string;
  mapId: string;
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
  lastTickAt: number;
  countdownEndsAt: number | null;
  version: number;
  players: {
    p1: RoomPlayerInfo;
    p2: RoomPlayerInfo | null;
  };
  game: GameState;
}

export interface PublicRoomSnapshot {
  roomId: string;
  mapId: string;
  status: RoomStatus;
  version: number;
  serverNow: number;
  countdownRemainingMs: number;
  youAre: "p1" | "p2";
  players: {
    p1: { name: string; ready: boolean; online: boolean };
    p2: { name: string; ready: boolean; online: boolean } | null;
  };
  game: GameState;
}
