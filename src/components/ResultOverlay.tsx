"use client";

import React from "react";
import { Home, RotateCcw, ShieldAlert, Trophy } from "lucide-react";
import { TICK_RATE } from "@/lib/game/engine";
import type { FactionId, GameState } from "@/lib/game/types";

interface ResultOverlayProps {
  game: GameState;
  playerFaction: Exclude<FactionId, "neutral">;
  isOnline: boolean;
  canRematch: boolean;
  rematchLoading?: boolean;
  onRematch: () => void;
  onExit: () => void;
}

export default function ResultOverlay({
  game,
  playerFaction,
  isOnline,
  canRematch,
  rematchLoading = false,
  onRematch,
  onExit,
}: ResultOverlayProps) {
  const won = game.winner === playerFaction;
  const myStats = game.stats[playerFaction];
  const durationSec = Math.max(1, Math.round(game.tick / TICK_RATE));
  const mins = Math.floor(durationSec / 60);
  const secs = durationSec % 60;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4">
      <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-7 text-center space-y-5 border border-slate-600/50">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl shadow-xl ${
            won
              ? "bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-amber-500/35"
              : "bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-rose-500/35"
          }`}
        >
          {won ? <Trophy className="h-9 w-9" /> : <ShieldAlert className="h-9 w-9" />}
        </div>

        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">
            {won ? "شما پیروز شدید!" : "شکست در نبرد"}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
            {won
              ? "تمام ایالت‌های نقشه تحت فرمان شما درآمد!"
              : "نیروهای رقیب بر نقشه مسلط شدند. دوباره تلاش کنید!"}
          </p>
        </div>

        {/* Match Stats */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3">
            <div className="text-[11px] text-slate-400">نیروی اعزامی</div>
            <div className="mt-1 text-lg font-black text-sky-300">
              {myStats.sent.toLocaleString("fa-IR")}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3">
            <div className="text-[11px] text-slate-400">ایالت تسخیرشده</div>
            <div className="mt-1 text-lg font-black text-emerald-300">
              {myStats.captured.toLocaleString("fa-IR")}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3">
            <div className="text-[11px] text-slate-400">مدت نبرد</div>
            <div className="mt-1 text-lg font-black text-amber-300">
              {mins > 0
                ? `${mins.toLocaleString("fa-IR")}:${String(secs).padStart(2, "0")}`
                : `${secs.toLocaleString("fa-IR")} ثانیه`}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          {canRematch && (
            <button
              type="button"
              onClick={onRematch}
              disabled={rematchLoading}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 px-5 py-3 text-sm font-black text-white shadow-lg hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isOnline ? "مسابقه مجدد" : "بازی دوباره"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-5 py-3 text-sm font-bold text-slate-100 hover:bg-slate-700 transition cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>منوی اصلی</span>
          </button>
        </div>
      </div>
    </div>
  );
}
