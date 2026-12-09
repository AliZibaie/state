"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Map as MapIcon,
  ShieldCheck,
  Swords,
} from "lucide-react";
import { MAPS } from "@/lib/game/maps";
import type { PublicRoomSnapshot } from "@/lib/game/types";

interface OnlineLobbyProps {
  snapshot: PublicRoomSnapshot;
  roomPassword: string;
  onChangeMap: (mapId: string) => void;
  onLeave: () => void;
}

export default function OnlineLobby({
  snapshot,
  roomPassword,
  onChangeMap,
  onLeave,
}: OnlineLobbyProps) {
  const [showPass, setShowPass] = useState(true);
  const [copied, setCopied] = useState(false);

  const isHost = snapshot.youAre === "p1";
  const currentMap = MAPS.find((m) => m.id === snapshot.mapId) ?? MAPS[0];
  const countdownSec = Math.ceil(snapshot.countdownRemainingMs / 1000);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-screen tactical-bg px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-2xl glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-300">
              <Swords className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">اتاق نبرد دونفره</h2>
              <p className="text-xs text-slate-400">
                {snapshot.status === "countdown"
                  ? "هر دو فرمانده حاضر شدند! نبرد در حال آغاز است..."
                  : "رمز اتاق را به دوستتان بدهید تا از همین صفحه وارد شود"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-bold text-slate-300 hover:border-rose-500/60 hover:text-rose-200 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>خروج</span>
          </button>
        </div>

        {/* Password display box */}
        <div className="rounded-2xl border border-sky-500/30 bg-sky-950/25 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-sky-300">
              رمز ورود به این اتاق
            </div>
            <div className="mt-1 text-lg sm:text-xl font-black tracking-wider text-white font-mono">
              {showPass ? roomPassword : "••••••••"}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="rounded-xl border border-slate-700 bg-slate-900/80 p-2.5 text-slate-300 hover:text-white transition cursor-pointer"
              title={showPass ? "مخفی کردن رمز" : "نمایش رمز"}
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-xl bg-sky-500/20 border border-sky-400/40 px-3.5 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/30 transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>کپی شد</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>کپی رمز</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Player slots */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-sky-500/40 bg-sky-950/30 p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-sky-300">
                بازیکن ۱ (آبی فیروزه‌ای) {snapshot.youAre === "p1" ? "• شما" : ""}
              </div>
              <div className="mt-1 text-base font-extrabold text-white">
                {snapshot.players.p1.name}
              </div>
            </div>
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
          </div>

          <div
            className={`rounded-2xl border p-4 flex items-center justify-between ${
              snapshot.players.p2
                ? "border-rose-500/40 bg-rose-950/30"
                : "border-dashed border-slate-700 bg-slate-900/40"
            }`}
          >
            <div>
              <div className="text-[11px] font-bold text-rose-300">
                بازیکن ۲ (قرمز یاقوتی) {snapshot.youAre === "p2" ? "• شما" : ""}
              </div>
              <div className="mt-1 text-base font-extrabold text-white">
                {snapshot.players.p2
                  ? snapshot.players.p2.name
                  : "در انتظار ورود حریف..."}
              </div>
            </div>
            {snapshot.players.p2 ? (
              <ShieldCheck className="h-6 w-6 text-emerald-400" />
            ) : (
              <Loader2 className="h-5 w-5 text-slate-400 animate-spin" />
            )}
          </div>
        </div>

        {/* Countdown Banner */}
        {snapshot.status === "countdown" && (
          <div className="rounded-2xl bg-gradient-to-l from-sky-500/25 via-indigo-500/25 to-rose-500/25 border border-sky-400/50 p-5 text-center animate-pulse">
            <div className="text-xs font-bold text-sky-200">آماده نبرد شوید</div>
            <div className="mt-1 text-4xl font-black text-white">
              {Math.max(1, countdownSec).toLocaleString("fa-IR")}
            </div>
          </div>
        )}

        {/* Map selector (interactive for host while waiting) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-slate-300">
              <MapIcon className="h-4 w-4 text-sky-400" />
              <span>نقشه انتخاب‌شده: {currentMap.nameFa}</span>
            </span>
            {isHost && snapshot.status === "waiting" && (
              <span className="text-slate-400">می‌توانید نقشه را تغییر دهید</span>
            )}
          </div>

          {isHost && snapshot.status === "waiting" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MAPS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeMap(m.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                    m.id === snapshot.mapId
                      ? "border-sky-400 bg-sky-500/20 text-sky-100"
                      : "border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-white"
                  }`}
                >
                  {m.nameFa}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
