"use client";

import React from "react";
import {
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { FACTION_PALETTES, getMapById } from "@/lib/game/maps";
import type { FactionSummary } from "@/lib/game/engine";
import type { FactionId, GameMode, GameSpeed } from "@/lib/game/types";

interface GameHudProps {
  mapId: string;
  mode: GameMode;
  playerFaction: Exclude<FactionId, "neutral">;
  activeFactions: Exclude<FactionId, "neutral">[];
  summaries: Record<FactionId, FactionSummary>;
  sendRatio: number;
  onChangeSendRatio: (ratio: number) => void;
  gameSpeed: GameSpeed;
  onChangeSpeed: (speed: GameSpeed) => void;
  paused: boolean;
  onTogglePause: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onRestart?: () => void;
  onExit: () => void;
  opponentName?: string;
  opponentOnline?: boolean;
}

const RATIOS: { value: number; label: string }[] = [
  { value: 0.5, label: "۵۰٪" },
  { value: 0.75, label: "۷۵٪" },
  { value: 1, label: "۱۰۰٪" },
];

const SPEEDS: { value: GameSpeed; label: string }[] = [
  { value: 1, label: "۱×" },
  { value: 1.5, label: "۱.۵×" },
  { value: 2, label: "۲×" },
];

export default function GameHud({
  mapId,
  mode,
  playerFaction,
  activeFactions,
  summaries,
  sendRatio,
  onChangeSendRatio,
  gameSpeed,
  onChangeSpeed,
  paused,
  onTogglePause,
  muted,
  onToggleMute,
  onRestart,
  onExit,
  opponentName,
  opponentOnline,
}: GameHudProps) {
  const map = getMapById(mapId);
  const isOnline = mode === "online-2p";
  const totalNonNeutralTroops = activeFactions.reduce(
    (acc, f) => acc + summaries[f].troops,
    0
  );

  return (
    <div className="w-full glass-panel rounded-2xl px-3 py-2.5 sm:px-4 flex flex-wrap items-center justify-between gap-3">
      {/* Right side (RTL start): Map info + player color badge */}
      <div className="flex items-center gap-2.5">
        <span
          className="h-3.5 w-3.5 rounded-full ring-2 ring-white/40 shrink-0"
          style={{ backgroundColor: FACTION_PALETTES[playerFaction].fill }}
        />
        <div className="leading-tight">
          <div className="text-xs sm:text-sm font-extrabold text-white">
            {map.nameFa}
          </div>
          <div className="text-[11px] text-slate-400">
            شما: {FACTION_PALETTES[playerFaction].nameFa}
          </div>
        </div>

        {isOnline && (
          <div
            className={`mr-1 flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
              opponentOnline
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                : "border-amber-500/40 bg-amber-950/50 text-amber-300"
            }`}
          >
            {opponentOnline ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span>{opponentName ?? "حریف"}</span>
          </div>
        )}
      </div>

      {/* Center: Power Dominance Bar across active factions */}
      <div className="flex-1 min-w-[200px] max-w-md space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold">
          {activeFactions.map((f) => (
            <span
              key={f}
              className="flex items-center gap-1"
              style={{ color: FACTION_PALETTES[f].border }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: FACTION_PALETTES[f].fill }}
              />
              <span>{summaries[f].troops.toLocaleString("fa-IR")}</span>
              <span className="text-slate-500 text-[10px]">
                ({summaries[f].territories.toLocaleString("fa-IR")})
              </span>
            </span>
          ))}
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90 flex">
          {activeFactions.map((f) => {
            const pct =
              totalNonNeutralTroops > 0
                ? (summaries[f].troops / totalNonNeutralTroops) * 100
                : 100 / activeFactions.length;
            return (
              <div
                key={f}
                className="h-full transition-all duration-200"
                style={{
                  width: `${pct}%`,
                  backgroundColor: FACTION_PALETTES[f].fill,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Left side (RTL end): Tactical controls */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Send ratio selector */}
        <div className="flex items-center rounded-xl border border-slate-700/80 bg-slate-950/75 p-0.5">
          {RATIOS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => onChangeSendRatio(r.value)}
              className={`rounded-lg px-2 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                sendRatio === r.value
                  ? "bg-sky-500 text-white shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="درصد اعزام نیرو در هر حمله"
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Speed selector (bot mode only) */}
        {!isOnline && (
          <div className="hidden sm:flex items-center rounded-xl border border-slate-700/80 bg-slate-950/75 p-0.5">
            {SPEEDS.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => onChangeSpeed(s.value)}
                className={`rounded-lg px-2 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                  gameSpeed === s.value
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="سرعت بازی"
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        {!isOnline && (
          <button
            type="button"
            onClick={onTogglePause}
            className="rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-200 hover:border-sky-400 transition cursor-pointer"
            title={paused ? "ادامه بازی" : "توقف موقت"}
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        )}

        {!isOnline && onRestart && (
          <button
            type="button"
            onClick={onRestart}
            className="rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-200 hover:border-amber-400 transition cursor-pointer"
            title="شروع مجدد"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className="rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-200 hover:border-slate-500 transition cursor-pointer"
          title={muted ? "وصل صدا" : "قطع صدا"}
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-rose-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-sky-400" />
          )}
        </button>

        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/50 px-2.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/60 transition cursor-pointer"
          title="خروج به منوی اصلی"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden md:inline">خروج</span>
        </button>
      </div>
    </div>
  );
}
