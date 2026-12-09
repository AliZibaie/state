"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { runBotDecisions } from "@/lib/game/ai";
import {
  cloneGameState,
  computeFactionSummaries,
  createInitialGameState,
  dispatchAttackOrder,
  stepSimulationTick,
  TICK_MS,
  type FactionSummary,
} from "@/lib/game/engine";
import { getMapGeometry } from "@/lib/game/maps";
import { soundEngine } from "@/lib/game/sound";
import type {
  AIDifficulty,
  FactionId,
  GameEvent,
  GameSpeed,
  GameState,
  PublicRoomSnapshot,
} from "@/lib/game/types";
import GameCanvas from "./GameCanvas";
import GameHud, { MobileActionBar } from "./GameHud";
import MainMenu from "./MainMenu";
import OnlineLobby from "./OnlineLobby";
import ResultOverlay from "./ResultOverlay";

type Screen = "menu" | "playing-bot" | "online-lobby" | "playing-online";

interface OnlineSession {
  roomId: string;
  token: string;
  password: string;
}

const SESSION_STORAGE_KEY = "state-conquest-online-v1";

interface SavedSession {
  roomId: string;
  token: string;
  password: string;
  recoveryToken?: string;
}

function loadSavedSession(): SavedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedSession;
  } catch {
    return null;
  }
}

function persistSavedSession(session: SavedSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export default function GameApp() {
  const [screen, setScreen] = useState<Screen>("menu");
  const [selectedMapId, setSelectedMapId] = useState<string>("crimson-strait");
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>("medium");
  const [botFormat, setBotFormat] = useState<"bot-1v1" | "bot-ffa">("bot-1v1");
  const [gameSpeed, setGameSpeed] = useState<GameSpeed>(1);
  const [sendRatio, setSendRatio] = useState<number>(1);
  const [selectAllTrigger, setSelectAllTrigger] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  // Online room states
  const [onlineSession, setOnlineSession] = useState<OnlineSession | null>(null);
  const [onlineSnapshot, setOnlineSnapshot] = useState<PublicRoomSnapshot | null>(
    null
  );
  const [onlineLoading, setOnlineLoading] = useState<boolean>(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineErrorCode, setOnlineErrorCode] = useState<string | null>(null);
  const [rematchLoading, setRematchLoading] = useState<boolean>(false);

  // Authoritative/rendered game state lives in refs for 60fps zero-re-render Canvas performance
  const stateRef = useRef<GameState>(
    createInitialGameState("crimson-strait", "bot-1v1")
  );
  const eventsQueueRef = useRef<GameEvent[]>([]);
  const lastAppliedVersionRef = useRef<number>(0);
  const recoveryTokenRef = useRef<string | null>(null);
  const winnerSoundPlayedRef = useRef<boolean>(false);

  // Throttled HUD snapshot derived from stateRef
  const [hudSummaries, setHudSummaries] = useState<
    Record<FactionId, FactionSummary>
  >(() => computeFactionSummaries(stateRef.current));
  const [winnerState, setWinnerState] = useState<GameState | null>(null);

  const playerFaction: Exclude<FactionId, "neutral"> =
    screen === "playing-online" && onlineSnapshot
      ? onlineSnapshot.youAre
      : "p1";

  const handleToggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  }, []);

  const handleSelectAll = useCallback(() => {
    setSelectAllTrigger((n) => n + 1);
  }, []);

  // Reconcile incoming authoritative server snapshot cleanly without flicker
  const applyServerSnapshot = useCallback(
    (snapshot: PublicRoomSnapshot, recoveryToken?: string) => {
      if (recoveryToken) {
        recoveryTokenRef.current = recoveryToken;
      }
      if (snapshot.version < lastAppliedVersionRef.current) {
        return;
      }

    const prev = stateRef.current;
    const nextGame = cloneGameState(snapshot.game);

    // Emit capture visual events when ownership changes between snapshots
    if (
      prev.mapId === nextGame.mapId &&
      prev.territories.length === nextGame.territories.length
    ) {
      const geometries = getMapGeometry(nextGame.mapId);
      for (let i = 0; i < nextGame.territories.length; i++) {
        if (
          prev.territories[i].owner !== nextGame.territories[i].owner &&
          nextGame.territories[i].owner !== "neutral"
        ) {
          eventsQueueRef.current.push({
            type: "capture",
            tick: nextGame.tick,
            x: geometries[i].x,
            y: geometries[i].y,
            owner: nextGame.territories[i].owner,
            targetId: i,
          });
        }
      }
    }

    lastAppliedVersionRef.current = snapshot.version;
    stateRef.current = nextGame;
    setOnlineSnapshot(snapshot);
    setHudSummaries(computeFactionSummaries(nextGame));

    if (snapshot.status === "playing") {
      winnerSoundPlayedRef.current = false;
      setWinnerState(null);
      setScreen("playing-online");
    } else if (snapshot.status === "waiting" || snapshot.status === "countdown") {
      winnerSoundPlayedRef.current = false;
      setWinnerState(null);
      setScreen("online-lobby");
    } else if (snapshot.status === "finished") {
      setScreen("playing-online");
      setWinnerState(cloneGameState(nextGame));
      if (!winnerSoundPlayedRef.current && nextGame.winner !== null) {
        winnerSoundPlayedRef.current = true;
        soundEngine.playVictory(nextGame.winner === snapshot.youAre);
      }
    }
  }, []);

  // Start a local Bot match
  const handleStartBotMatch = useCallback(() => {
    const initial = createInitialGameState(selectedMapId, botFormat);
    stateRef.current = initial;
    eventsQueueRef.current = [];
    winnerSoundPlayedRef.current = false;
    setPaused(false);
    setWinnerState(null);
    setHudSummaries(computeFactionSummaries(initial));
    setScreen("playing-bot");
  }, [selectedMapId, botFormat]);

  // Create online password room
  const handleCreateOnlineRoom = useCallback(
    async (params: { password: string; playerName: string; mapId: string }) => {
      setOnlineLoading(true);
      setOnlineError(null);
      setOnlineErrorCode(null);
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "create", ...params }),
        });
        const data = (await res.json()) as {
          token?: string;
          snapshot?: PublicRoomSnapshot;
          recoveryToken?: string;
          error?: string;
          code?: string;
        };
        if (!res.ok || !data.token || !data.snapshot) {
          setOnlineError(data.error ?? "خطا در ساخت اتاق.");
          setOnlineErrorCode(data.code ?? null);
          return;
        }
        lastAppliedVersionRef.current = 0;
        recoveryTokenRef.current = data.recoveryToken ?? null;
        const nextSession: OnlineSession = {
          roomId: data.snapshot.roomId,
          token: data.token,
          password: params.password,
        };
        setOnlineSession(nextSession);
        persistSavedSession({
          ...nextSession,
          recoveryToken: data.recoveryToken,
        });
        applyServerSnapshot(data.snapshot, data.recoveryToken);
      } catch {
        setOnlineError("ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید.");
      } finally {
        setOnlineLoading(false);
      }
    },
    [applyServerSnapshot]
  );

  // Join existing online password room (supports seamless reconnect via stored token)
  const handleJoinOnlineRoom = useCallback(
    async (params: { password: string; playerName: string }) => {
      setOnlineLoading(true);
      setOnlineError(null);
      setOnlineErrorCode(null);
      try {
        const saved = loadSavedSession();
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            op: "join",
            ...params,
            previousToken: saved?.token,
            recoveryToken: saved?.recoveryToken,
          }),
        });
        const data = (await res.json()) as {
          token?: string;
          snapshot?: PublicRoomSnapshot;
          recoveryToken?: string;
          error?: string;
        };
        if (!res.ok || !data.token || !data.snapshot) {
          setOnlineError(data.error ?? "اتاقی با این رمز یافت نشد.");
          return;
        }
        lastAppliedVersionRef.current = 0;
        recoveryTokenRef.current = data.recoveryToken ?? null;
        const nextSession: OnlineSession = {
          roomId: data.snapshot.roomId,
          token: data.token,
          password: params.password,
        };
        setOnlineSession(nextSession);
        persistSavedSession({
          ...nextSession,
          recoveryToken: data.recoveryToken,
        });
        applyServerSnapshot(data.snapshot, data.recoveryToken);
      } catch {
        setOnlineError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
      } finally {
        setOnlineLoading(false);
      }
    },
    [applyServerSnapshot]
  );

  // Exit to main menu (only triggered explicitly by the player clicking Exit)
  const handleExitToMenu = useCallback(async () => {
    const session = onlineSession;
    setOnlineSession(null);
    setOnlineSnapshot(null);
    setWinnerState(null);
    setPaused(false);
    lastAppliedVersionRef.current = 0;
    recoveryTokenRef.current = null;
    persistSavedSession(null);
    setScreen("menu");

    if (session) {
      try {
        await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            op: "action",
            roomId: session.roomId,
            token: session.token,
            action: { type: "leave" },
          }),
        });
      } catch {
        // Ignore network errors on exit
      }
    }
  }, [onlineSession]);

  // Host map change while waiting in lobby
  const handleOnlineMapChange = useCallback(
    async (mapId: string) => {
      if (!onlineSession) return;
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            op: "action",
            roomId: onlineSession.roomId,
            token: onlineSession.token,
            recoveryToken: recoveryTokenRef.current ?? undefined,
            action: { type: "setMap", mapId },
          }),
        });
        const data = (await res.json()) as {
          snapshot?: PublicRoomSnapshot;
          recoveryToken?: string;
        };
        if (res.ok && data.snapshot) {
          applyServerSnapshot(data.snapshot, data.recoveryToken);
        }
      } catch {
        // Ignore transient failure
      }
    },
    [onlineSession, applyServerSnapshot]
  );

  // Online rematch trigger
  const handleOnlineRematch = useCallback(async () => {
    if (!onlineSession) return;
    setRematchLoading(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            op: "action",
            roomId: onlineSession.roomId,
            token: onlineSession.token,
            recoveryToken: recoveryTokenRef.current ?? undefined,
            action: { type: "rematch" },
          }),
        });
        const data = (await res.json()) as {
          snapshot?: PublicRoomSnapshot;
          recoveryToken?: string;
        };
        if (res.ok && data.snapshot) {
          applyServerSnapshot(data.snapshot, data.recoveryToken);
        }
    } catch {
      // Ignore transient error
    } finally {
      setRematchLoading(false);
    }
  }, [onlineSession, applyServerSnapshot]);

  // Dispatch player attack/reinforcement order (local instant or optimistic + server)
  const handleDispatch = useCallback(
    (fromIds: number[], toId: number, ratio: number) => {
      if (screen === "playing-bot") {
        if (paused || stateRef.current.winner !== null) return;
        dispatchAttackOrder(
          stateRef.current,
          "p1",
          fromIds,
          toId,
          ratio,
          eventsQueueRef.current
        );
        return;
      }

      if (screen === "playing-online" && onlineSession && onlineSnapshot) {
        if (onlineSnapshot.status !== "playing") return;

        // Optimistic local dispatch for zero-latency visual response
        dispatchAttackOrder(
          stateRef.current,
          onlineSnapshot.youAre,
          fromIds,
          toId,
          ratio,
          eventsQueueRef.current
        );

        void (async () => {
          try {
            const res = await fetch("/api/rooms", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                op: "action",
                roomId: onlineSession.roomId,
                token: onlineSession.token,
                recoveryToken: recoveryTokenRef.current ?? undefined,
                action: { type: "attack", fromIds, toId, ratio },
              }),
            });
            const data = (await res.json()) as {
              snapshot?: PublicRoomSnapshot;
              recoveryToken?: string;
            };
            if (res.ok && data.snapshot) {
              applyServerSnapshot(data.snapshot, data.recoveryToken);
            }
          } catch {
            // Next sync tick will smoothly reconcile state
          }
        })();
      }
    },
    [screen, paused, onlineSession, onlineSnapshot, applyServerSnapshot]
  );

  // Local 60fps simulation loop for Bot mode
  useEffect(() => {
    if (screen !== "playing-bot") return;

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let lastHudSync = 0;

    const loop = (now: number) => {
      const dtMs = Math.min(100, now - lastTime);
      lastTime = now;

      if (!paused && stateRef.current.winner === null) {
        accumulator += dtMs * gameSpeed;

        let steps = 0;
        while (accumulator >= TICK_MS && steps < 6) {
          stepSimulationTick(stateRef.current, eventsQueueRef.current);

          for (const faction of stateRef.current.activeFactions) {
            if (faction === "p1") continue;
            runBotDecisions(
              stateRef.current,
              faction,
              aiDifficulty,
              eventsQueueRef.current
            );
          }

          accumulator -= TICK_MS;
          steps += 1;

          if (stateRef.current.winner !== null) {
            const finalCopy = cloneGameState(stateRef.current);
            setWinnerState(finalCopy);
            setHudSummaries(computeFactionSummaries(finalCopy));
            if (!winnerSoundPlayedRef.current) {
              winnerSoundPlayedRef.current = true;
              soundEngine.playVictory(finalCopy.winner === "p1");
            }
            break;
          }
        }
      }

      if (now - lastHudSync >= 160) {
        lastHudSync = now;
        setHudSummaries(computeFactionSummaries(stateRef.current));
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [screen, paused, gameSpeed, aiDifficulty]);

  // Smooth local client prediction loop during active Online play
  useEffect(() => {
    if (screen !== "playing-online" || onlineSnapshot?.status !== "playing") {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;

    const loop = (now: number) => {
      const dtMs = Math.min(80, now - lastTime);
      lastTime = now;
      accumulator += dtMs;

      let steps = 0;
      while (accumulator >= TICK_MS && steps < 3) {
        if (stateRef.current.winner === null) {
          stepSimulationTick(stateRef.current);
        }
        accumulator -= TICK_MS;
        steps += 1;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [screen, onlineSnapshot?.status]);

  // Authoritative server sync poller for Online lobby & match
  useEffect(() => {
    if (
      (screen !== "online-lobby" && screen !== "playing-online") ||
      !onlineSession
    ) {
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const pollInterval =
      screen === "playing-online" && onlineSnapshot?.status === "playing"
        ? 250
        : 750;

    const poll = async () => {
      if (cancelled) return;
      if (!inFlight) {
        inFlight = true;
        try {
          const qs = new URLSearchParams({
            roomId: onlineSession.roomId,
            token: onlineSession.token,
          });
          const res = await fetch(`/api/rooms?${qs.toString()}`, {
            cache: "no-store",
          });

          if ((res.status === 404 || res.status === 403) && recoveryTokenRef.current) {
            // Self-heal cold or stale serverless containers without ever kicking the player out
            const healRes = await fetch("/api/rooms", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                op: "rehydrate",
                token: onlineSession.token,
                recoveryToken: recoveryTokenRef.current,
              }),
            });
            if (healRes.ok) {
              const healed = (await healRes.json()) as {
                snapshot?: PublicRoomSnapshot;
                recoveryToken?: string;
              };
              if (!cancelled && healed.snapshot) {
                applyServerSnapshot(healed.snapshot, healed.recoveryToken);
                persistSavedSession({
                  ...onlineSession,
                  recoveryToken: healed.recoveryToken ?? recoveryTokenRef.current ?? undefined,
                });
              }
            }
          } else if (res.ok) {
            const data = (await res.json()) as {
              snapshot?: PublicRoomSnapshot;
              recoveryToken?: string;
            };
            if (!cancelled && data.snapshot) {
              applyServerSnapshot(data.snapshot, data.recoveryToken);
              if (data.recoveryToken) {
                persistSavedSession({
                  ...onlineSession,
                  recoveryToken: data.recoveryToken,
                });
              }
            }
          }
        } catch {
          // Transient network hiccup; keep player in match and retry next cycle
        } finally {
          inFlight = false;
        }
      }

      if (!cancelled) {
        timerId = setTimeout(poll, pollInterval);
      }
    };

    timerId = setTimeout(poll, pollInterval);
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [screen, onlineSession, onlineSnapshot?.status, applyServerSnapshot]);

  // Render screens
  if (screen === "menu") {
    return (
      <MainMenu
        selectedMapId={selectedMapId}
        onSelectMap={setSelectedMapId}
        aiDifficulty={aiDifficulty}
        onSelectDifficulty={setAiDifficulty}
        botFormat={botFormat}
        onSelectBotFormat={setBotFormat}
        gameSpeed={gameSpeed}
        onSelectSpeed={setGameSpeed}
        muted={muted}
        onToggleMute={handleToggleMute}
        onStartBotMatch={handleStartBotMatch}
        onCreateOnlineRoom={handleCreateOnlineRoom}
        onJoinOnlineRoom={handleJoinOnlineRoom}
        onlineLoading={onlineLoading}
        onlineError={onlineError}
        onlineErrorCode={onlineErrorCode}
        onClearError={() => {
          setOnlineError(null);
          setOnlineErrorCode(null);
        }}
      />
    );
  }

  if (screen === "online-lobby" && onlineSnapshot && onlineSession) {
    return (
      <OnlineLobby
        snapshot={onlineSnapshot}
        roomPassword={onlineSession.password}
        onChangeMap={handleOnlineMapChange}
        onLeave={handleExitToMenu}
      />
    );
  }

  const isOnline = screen === "playing-online";
  const opponentInfo =
    isOnline && onlineSnapshot
      ? onlineSnapshot.youAre === "p1"
        ? onlineSnapshot.players.p2
        : onlineSnapshot.players.p1
      : null;

  return (
    <div className="h-[100dvh] w-screen tactical-bg p-2 sm:p-4 flex flex-col gap-2 sm:gap-3 overflow-hidden">
      <GameHud
        mapId={stateRef.current.mapId}
        mode={stateRef.current.mode}
        playerFaction={playerFaction}
        activeFactions={stateRef.current.activeFactions}
        summaries={hudSummaries}
        sendRatio={sendRatio}
        onChangeSendRatio={setSendRatio}
        gameSpeed={gameSpeed}
        onChangeSpeed={setGameSpeed}
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
        muted={muted}
        onToggleMute={handleToggleMute}
        onSelectAll={handleSelectAll}
        onRestart={!isOnline ? handleStartBotMatch : undefined}
        onExit={handleExitToMenu}
        opponentName={opponentInfo?.name}
        opponentOnline={opponentInfo?.online}
      />

      <div className="relative flex-1 min-h-0 w-full">
        <GameCanvas
          stateRef={stateRef}
          eventsQueueRef={eventsQueueRef}
          playerFaction={playerFaction}
          sendRatio={sendRatio}
          interactive={!paused && winnerState === null}
          selectAllTrigger={selectAllTrigger}
          onDispatch={handleDispatch}
        />

        {paused && !isOnline && winnerState === null && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm rounded-2xl">
            <div className="glass-panel rounded-3xl px-8 py-6 text-center space-y-4">
              <div className="text-xl font-black text-white">بازی متوقف شد</div>
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="rounded-xl bg-sky-500 px-6 py-2.5 text-sm font-black text-white hover:bg-sky-400 transition cursor-pointer"
              >
                ادامه نبرد
              </button>
            </div>
          </div>
        )}

        {winnerState && (
          <ResultOverlay
            game={winnerState}
            playerFaction={playerFaction}
            isOnline={isOnline}
            canRematch={
              !isOnline || Boolean(onlineSnapshot?.players.p2 !== null)
            }
            rematchLoading={rematchLoading}
            onRematch={isOnline ? handleOnlineRematch : handleStartBotMatch}
            onExit={handleExitToMenu}
          />
        )}
      </div>

      <MobileActionBar
        isOnline={isOnline}
        sendRatio={sendRatio}
        onChangeSendRatio={setSendRatio}
        gameSpeed={gameSpeed}
        onChangeSpeed={setGameSpeed}
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
        muted={muted}
        onToggleMute={handleToggleMute}
        onSelectAll={handleSelectAll}
        onRestart={!isOnline ? handleStartBotMatch : undefined}
      />
    </div>
  );
}
