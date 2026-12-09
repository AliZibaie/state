"use client";

import React, { useState } from "react";
import {
  Bot,
  Copy,
  Check,
  Dices,
  Gauge,
  KeyRound,
  Lock,
  MousePointerClick,
  Play,
  Shield,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { MAPS } from "@/lib/game/maps";
import type { AIDifficulty, GameSpeed } from "@/lib/game/types";
import MapPreviewCard from "./MapPreviewCard";

interface MainMenuProps {
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  aiDifficulty: AIDifficulty;
  onSelectDifficulty: (diff: AIDifficulty) => void;
  botFormat: "bot-1v1" | "bot-ffa";
  onSelectBotFormat: (fmt: "bot-1v1" | "bot-ffa") => void;
  gameSpeed: GameSpeed;
  onSelectSpeed: (speed: GameSpeed) => void;
  muted: boolean;
  onToggleMute: () => void;
  onStartBotMatch: () => void;
  onCreateOnlineRoom: (params: {
    password: string;
    playerName: string;
    mapId: string;
  }) => Promise<void>;
  onJoinOnlineRoom: (params: {
    password: string;
    playerName: string;
  }) => Promise<void>;
  onlineLoading: boolean;
  onlineError: string | null;
  onClearError: () => void;
}

const DIFFICULTIES: {
  id: AIDifficulty;
  label: string;
  desc: string;
  accent: string;
}[] = [
  {
    id: "easy",
    label: "آسان",
    desc: "مناسب گرم‌کردن و تمرین",
    accent: "border-emerald-500/60 bg-emerald-500/15 text-emerald-300",
  },
  {
    id: "medium",
    label: "متوسط",
    desc: "توسعه متعادل و دفاع هوشمند",
    accent: "border-sky-500/60 bg-sky-500/15 text-sky-300",
  },
  {
    id: "hard",
    label: "سخت",
    desc: "تهاجمی با حملات هماهنگ",
    accent: "border-amber-500/60 bg-amber-500/15 text-amber-300",
  },
  {
    id: "master",
    label: "استاد",
    desc: "سرعت واکنش فوق‌العاده بالا",
    accent: "border-rose-500/60 bg-rose-500/15 text-rose-300",
  },
];

const SPEEDS: { id: GameSpeed; label: string }[] = [
  { id: 1, label: "عادی" },
  { id: 1.5, label: "سریع" },
  { id: 2, label: "توربو" },
];

function generateRoomPassword(): string {
  const words = ["atlas", "storm", "eagle", "crown", "nova", "titan", "delta", "pulse"];
  const word = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${word}-${num}`;
}

export default function MainMenu({
  selectedMapId,
  onSelectMap,
  aiDifficulty,
  onSelectDifficulty,
  botFormat,
  onSelectBotFormat,
  gameSpeed,
  onSelectSpeed,
  muted,
  onToggleMute,
  onStartBotMatch,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onlineLoading,
  onlineError,
  onClearError,
}: MainMenuProps) {
  const [activeTab, setActiveTab] = useState<"bot" | "online">("bot");
  const [onlineAction, setOnlineAction] = useState<"create" | "join">("create");
  const [password, setPassword] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [copied, setCopied] = useState(false);

  const selectedMap = MAPS.find((m) => m.id === selectedMapId) ?? MAPS[0];

  const handleGeneratePassword = () => {
    onClearError();
    const generated = generateRoomPassword();
    setPassword(generated);
  };

  const handleCopyPassword = async () => {
    if (!password.trim()) return;
    try {
      await navigator.clipboard.writeText(password.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable on non-HTTPS origins
    }
  };

  const handleOnlineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || onlineLoading) return;
    if (onlineAction === "create") {
      await onCreateOnlineRoom({
        password: password.trim(),
        playerName: playerName.trim(),
        mapId: selectedMapId,
      });
    } else {
      await onJoinOnlineRoom({
        password: password.trim(),
        playerName: playerName.trim(),
      });
    }
  };

  return (
    <div className="min-h-screen tactical-bg px-4 py-6 sm:px-6 lg:px-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-5xl space-y-6">
        {/* Top brand header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 shadow-[0_0_30px_rgba(14,165,233,0.45)] border border-sky-300/30">
              <Swords className="h-7 w-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                نبرد ایالت‌ها
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                استراتژی سریع تسخیر سرزمین‌ها — دونفره با رمز اتاق یا نبرد با ربات
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/75 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:bg-slate-800 transition cursor-pointer"
          >
            {muted ? (
              <>
                <VolumeX className="h-4 w-4 text-rose-400" />
                <span>صدا قطع</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-sky-400" />
                <span>صدا فعال</span>
              </>
            )}
          </button>
        </header>

        {/* Primary mode switcher */}
        <div className="grid grid-cols-2 gap-3 p-1.5 rounded-2xl glass-panel">
          <button
            type="button"
            onClick={() => {
              setActiveTab("bot");
              onClearError();
            }}
            className={`flex items-center justify-center gap-2.5 rounded-xl py-3.5 px-4 text-sm sm:text-base font-bold transition-all cursor-pointer ${
              activeTab === "bot"
                ? "bg-gradient-to-l from-sky-500 to-blue-600 text-white shadow-[0_6px_24px_rgba(14,165,233,0.35)]"
                : "text-slate-300 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <Bot className="h-5 w-5" />
            <span>نبرد با ربات هوشمند</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("online");
              onClearError();
            }}
            className={`flex items-center justify-center gap-2.5 rounded-xl py-3.5 px-4 text-sm sm:text-base font-bold transition-all cursor-pointer ${
              activeTab === "online"
                ? "bg-gradient-to-l from-rose-500 to-pink-600 text-white shadow-[0_6px_24px_rgba(244,63,94,0.35)]"
                : "text-slate-300 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <Users className="h-5 w-5" />
            <span>دونفره آنلاین (با رمز)</span>
          </button>
        </div>

        {/* Main Panel Content */}
        {activeTab === "bot" ? (
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-6">
            {/* Settings row: Format + Difficulty + Speed */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* AI Difficulty */}
              <div className="lg:col-span-6 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Sparkles className="h-4 w-4 text-sky-400" />
                  <span>سطح هوش مصنوعی ربات</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DIFFICULTIES.map((d) => {
                    const isSelected = aiDifficulty === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onSelectDifficulty(d.id)}
                        className={`rounded-xl border p-2.5 text-center transition-all cursor-pointer ${
                          isSelected
                            ? `${d.accent} shadow-lg scale-[1.02]`
                            : "border-slate-700/70 bg-slate-900/50 text-slate-300 hover:border-slate-500"
                        }`}
                      >
                        <div className="text-sm font-extrabold">{d.label}</div>
                        <div className="mt-0.5 text-[10px] opacity-80 line-clamp-1">
                          {d.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Battle format */}
              <div className="lg:col-span-3 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  <span>نوع نبرد</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectBotFormat("bot-1v1")}
                    className={`rounded-xl border py-3 px-2 text-xs font-bold transition cursor-pointer ${
                      botFormat === "bot-1v1"
                        ? "border-sky-400 bg-sky-500/20 text-sky-200"
                        : "border-slate-700/70 bg-slate-900/50 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    ۱ در برابر ۱
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectBotFormat("bot-ffa")}
                    className={`rounded-xl border py-3 px-2 text-xs font-bold transition cursor-pointer ${
                      botFormat === "bot-ffa"
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : "border-slate-700/70 bg-slate-900/50 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    ۴ جانبه (۳ ربات)
                  </button>
                </div>
                {botFormat === "bot-ffa" && !selectedMap.supportsFfa && (
                  <p className="text-[11px] text-amber-300">
                    این نقشه دوئل ۱×۱ است؛ برای ۴ جانبه نقشه دارای برچسب «۴ نفره» انتخاب کنید.
                  </p>
                )}
              </div>

              {/* Game speed */}
              <div className="lg:col-span-3 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Gauge className="h-4 w-4 text-amber-400" />
                  <span>سرعت بازی</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SPEEDS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectSpeed(s.id)}
                      className={`rounded-xl border py-3 px-1.5 text-xs font-bold transition cursor-pointer ${
                        gameSpeed === s.id
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-slate-700/70 bg-slate-900/50 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Map Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-200">انتخاب نقشه نبرد</h2>
                <span className="text-xs text-slate-400">
                  نقشه انتخابی: <strong className="text-sky-300">{selectedMap.nameFa}</strong>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {MAPS.map((m) => (
                  <MapPreviewCard
                    key={m.id}
                    map={m}
                    selected={m.id === selectedMapId}
                    showFfaPreview={botFormat === "bot-ffa"}
                    onSelect={() => onSelectMap(m.id)}
                  />
                ))}
              </div>
            </div>

            {/* Start CTA */}
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onStartBotMatch}
                className="w-full sm:w-auto min-w-[260px] flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-l from-sky-500 via-blue-500 to-indigo-600 px-8 py-4 text-base font-black text-white shadow-[0_10px_30px_rgba(14,165,233,0.4)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>شروع نبرد</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-6">
            {/* Create vs Join toggle */}
            <div className="grid grid-cols-2 gap-2.5 max-w-md mx-auto bg-slate-950/70 p-1.5 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setOnlineAction("create");
                  onClearError();
                }}
                className={`rounded-lg py-2.5 text-sm font-bold transition cursor-pointer ${
                  onlineAction === "create"
                    ? "bg-rose-500/20 text-rose-200 border border-rose-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                ساخت اتاق با رمز
              </button>
              <button
                type="button"
                onClick={() => {
                  setOnlineAction("join");
                  onClearError();
                }}
                className={`rounded-lg py-2.5 text-sm font-bold transition cursor-pointer ${
                  onlineAction === "join"
                    ? "bg-sky-500/20 text-sky-200 border border-sky-500/50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                ورود با رمز دوست
              </button>
            </div>

            <form onSubmit={handleOnlineSubmit} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Room Password Input */}
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <KeyRound className="h-4 w-4 text-rose-400" />
                    <span>رمز اختصاصی اتاق (حداقل ۳ کاراکتر)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (onlineError) onClearError();
                      }}
                      placeholder={
                        onlineAction === "create"
                          ? "مثلاً: iran-9090 یا هر رمز دلخواه"
                          : "رمز اتاقی که دوستتان ساخته..."
                      }
                      maxLength={48}
                      autoComplete="off"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-3 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
                    />
                    {onlineAction === "create" && (
                      <>
                        <button
                          type="button"
                          onClick={handleGeneratePassword}
                          title="تولید رمز تصادفی"
                          className="flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-3 text-slate-200 hover:border-sky-400 hover:text-sky-300 transition cursor-pointer"
                        >
                          <Dices className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyPassword}
                          disabled={!password.trim()}
                          title="کپی رمز"
                          className="flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-3 text-slate-200 hover:border-emerald-400 hover:text-emerald-300 disabled:opacity-40 transition cursor-pointer"
                        >
                          {copied ? (
                            <Check className="h-5 w-5 text-emerald-400" />
                          ) : (
                            <Copy className="h-5 w-5" />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Nickname input */}
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Lock className="h-4 w-4 text-sky-400" />
                    <span>نام فرمانده (اختیاری)</span>
                  </label>
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder={
                      onlineAction === "create" ? "فرمانده ۱" : "فرمانده ۲"
                    }
                    maxLength={20}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-3 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
                  />
                </div>
              </div>

              {/* Map Picker for room host */}
              {onlineAction === "create" && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-slate-300">
                    انتخاب نقشه مسابقه دونفره
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {MAPS.map((m) => (
                      <MapPreviewCard
                        key={m.id}
                        map={m}
                        selected={m.id === selectedMapId}
                        onSelect={() => onSelectMap(m.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {onlineError && (
                <div className="rounded-xl border border-rose-500/50 bg-rose-950/50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-200">
                  {onlineError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-400">
                  بدون نیاز به لینک جداگانه! کافی است هر دو بازیکن همین رمز را وارد کنند.
                </p>
                <button
                  type="submit"
                  disabled={onlineLoading || password.trim().length < 3}
                  className="w-full sm:w-auto min-w-[230px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-rose-500 to-pink-600 px-7 py-3.5 text-sm sm:text-base font-black text-white shadow-[0_8px_25px_rgba(244,63,94,0.35)] hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {onlineLoading ? (
                    <span>در حال اتصال...</span>
                  ) : onlineAction === "create" ? (
                    <span>ساخت اتاق و انتظار برای حریف</span>
                  ) : (
                    <span>ورود به اتاق و شروع نبرد</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Quick UX controls hint bar */}
        <footer className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <MousePointerClick className="h-4 w-4 text-sky-400" />
            <span>برای حمله یا پشتیبانی، از ایالت خودتان به هدف بکشید</span>
          </span>
          <span className="text-slate-600 hidden sm:inline">•</span>
          <span>کشیدن روی چند ایالت خودی = حمله هماهنگ هم‌زمان</span>
          <span className="text-slate-600 hidden sm:inline">•</span>
          <span>دوبار لمس/کلیک یا کلید A = انتخاب همه ایالت‌ها</span>
        </footer>
      </div>
    </div>
  );
}
