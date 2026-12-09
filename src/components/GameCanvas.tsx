"use client";

import React, { useEffect, useRef } from "react";
import {
  FACTION_PALETTES,
  findTerritoryAtPoint,
  getMapById,
  getMapGeometry,
  MAP_HEIGHT,
  MAP_WIDTH,
} from "@/lib/game/maps";
import { soundEngine } from "@/lib/game/sound";
import type {
  FactionId,
  GameEvent,
  GameState,
  Point,
  TerritoryGeometry,
} from "@/lib/game/types";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface GameCanvasProps {
  stateRef: React.MutableRefObject<GameState>;
  eventsQueueRef: React.MutableRefObject<GameEvent[]>;
  playerFaction: Exclude<FactionId, "neutral">;
  sendRatio: number;
  interactive: boolean;
  selectAllTrigger?: number;
  onDispatch: (fromIds: number[], toId: number, ratio: number) => void;
}

const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

function toPersianNum(value: number): string {
  return String(Math.max(0, Math.floor(value))).replace(
    /\d/g,
    (d) => PERSIAN_DIGITS[Number(d)]
  );
}

/**
 * Projects a logical map coordinate (1000 x 620) into display-space coordinates.
 * In portrait mode (mobile phones), rotates 90 degrees counter-clockwise into 620 x 1000
 * so the map fills the tall viewport and Player 1 naturally starts at the bottom.
 */
function projectPoint(p: Point, isPortrait: boolean): Point {
  if (!isPortrait) return p;
  return { x: p.y, y: MAP_WIDTH - p.x };
}

function projectPolygon(poly: Point[], isPortrait: boolean): Point[] {
  if (!isPortrait) return poly;
  return poly.map((p) => ({ x: p.y, y: MAP_WIDTH - p.x }));
}

/**
 * Traces a closed polygon path with subtly rounded corners for natural coastlines.
 */
function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  cornerRadius = 9
): void {
  const n = points.length;
  if (n < 3) return;

  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    const r = Math.min(cornerRadius, len1 * 0.35, len2 * 0.35);

    const p1x = curr.x + (v1x / (len1 || 1)) * r;
    const p1y = curr.y + (v1y / (len1 || 1)) * r;
    const p2x = curr.x + (v2x / (len2 || 1)) * r;
    const p2y = curr.y + (v2y / (len2 || 1)) * r;

    if (i === 0) {
      ctx.moveTo(p1x, p1y);
    } else {
      ctx.lineTo(p1x, p1y);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
  }
  ctx.closePath();
}

function drawCrownIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  iconScale = 1
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(iconScale, iconScale);
  ctx.fillStyle = color;
  ctx.shadowColor = "rgba(251, 191, 36, 0.65)";
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(-9, 4.5);
  ctx.lineTo(-10, -4.5);
  ctx.lineTo(-4.5, 0);
  ctx.lineTo(0, -6.5);
  ctx.lineTo(4.5, 0);
  ctx.lineTo(10, -4.5);
  ctx.lineTo(9, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFortressIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  iconScale = 1
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(iconScale, iconScale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-7.5, -4.5);
  ctx.lineTo(-4.2, -4.5);
  ctx.lineTo(-4.2, -1);
  ctx.lineTo(-1.8, -1);
  ctx.lineTo(-1.8, -4.5);
  ctx.lineTo(1.8, -4.5);
  ctx.lineTo(1.8, -1);
  ctx.lineTo(4.2, -1);
  ctx.lineTo(4.2, -4.5);
  ctx.lineTo(7.5, -4.5);
  ctx.lineTo(7.5, 4.5);
  ctx.lineTo(-7.5, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export default function GameCanvas({
  stateRef,
  eventsQueueRef,
  playerFaction,
  sendRatio,
  interactive,
  selectAllTrigger = 0,
  onDispatch,
}: GameCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const sendRatioRef = useRef(sendRatio);
  sendRatioRef.current = sendRatio;
  const playerFactionRef = useRef(playerFaction);
  playerFactionRef.current = playerFaction;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const onDispatchRef = useRef(onDispatch);
  onDispatchRef.current = onDispatch;

  const interactionRef = useRef<{
    isDragging: boolean;
    pointerId: number | null;
    dragStartedOnSource: boolean;
    hasMovedSignificantly: boolean;
    startPoint: Point;
    pointerMapPos: Point;
    selectedSources: number[];
    hoveredId: number | null;
    shiftOrRightClick: boolean;
    lastTapTime: number;
    lastTapId: number | null;
  }>({
    isDragging: false,
    pointerId: null,
    dragStartedOnSource: false,
    hasMovedSignificantly: false,
    startPoint: { x: 0, y: 0 },
    pointerMapPos: { x: 0, y: 0 },
    selectedSources: [],
    hoveredId: null,
    shiftOrRightClick: false,
    lastTapTime: 0,
    lastTapId: null,
  });

  const particlesRef = useRef<Particle[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const shakeRef = useRef<number>(0);
  const territoryFlashRef = useRef<Map<number, number>>(new Map());
  const comboRef = useRef<{ count: number; lastCaptureAt: number }>({
    count: 0,
    lastCaptureAt: 0,
  });
  const transformRef = useRef<{
    scale: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
    isPortrait: boolean;
  }>({
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    isPortrait: false,
  });

  // External one-tap "Select All" trigger from mobile/desktop HUD
  useEffect(() => {
    if (selectAllTrigger <= 0 || !interactiveRef.current) return;
    const owned = stateRef.current.territories
      .filter((t) => t.owner === playerFactionRef.current && t.troops > 1)
      .map((t) => t.id);
    interactionRef.current.selectedSources = owned;
    if (owned.length > 0) soundEngine.playSelect();
  }, [selectAllTrigger, stateRef]);

  // Keyboard shortcuts: 'A' selects all owned territories, 'Escape' clears selection
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!interactiveRef.current) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "a" || e.key === "A" || e.key === "ش") {
        const owned = stateRef.current.territories
          .filter((t) => t.owner === playerFactionRef.current && t.troops > 1)
          .map((t) => t.id);
        interactionRef.current.selectedSources = owned;
        if (owned.length > 0) soundEngine.playSelect();
      } else if (e.key === "Escape") {
        interactionRef.current.selectedSources = [];
        interactionRef.current.isDragging = false;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [stateRef]);

  // High-DPI responsive resize + 60fps tactical map renderer
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resolvedFontFamily =
      window.getComputedStyle(document.body).fontFamily ||
      "system-ui, sans-serif";

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(260, rect.width);
      const cssH = Math.max(220, rect.height);

      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);

      // Automatically rotate to portrait orientation on tall mobile screens
      const isPortrait = cssH > cssW * 1.12;
      const logicalW = isPortrait ? MAP_HEIGHT : MAP_WIDTH;
      const logicalH = isPortrait ? MAP_WIDTH : MAP_HEIGHT;

      const scaleX = cssW / logicalW;
      const scaleY = cssH / logicalH;
      const scale = Math.min(scaleX, scaleY);
      const offsetX = (cssW - logicalW * scale) * 0.5;
      const offsetY = (cssH - logicalH * scale) * 0.5;

      transformRef.current = {
        scale,
        offsetX,
        offsetY,
        width: cssW,
        height: cssH,
        isPortrait,
      };
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const spawnParticles = (
      x: number,
      y: number,
      color: string,
      count: number,
      speedScale = 1
    ) => {
      const list = particlesRef.current;
      for (let i = 0; i < count; i++) {
        if (list.length > 260) break;
        const angle = Math.random() * Math.PI * 2;
        const speed = (40 + Math.random() * 115) * speedScale;
        const maxLife = 0.28 + Math.random() * 0.35;
        list.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: maxLife,
          maxLife,
          size: 2.2 + Math.random() * 3.2,
          color,
        });
      }
    };

    const spawnRipple = (x: number, y: number, color: string, maxRadius = 86) => {
      ripplesRef.current.push({
        x,
        y,
        radius: 16,
        maxRadius,
        life: 0.55,
        maxLife: 0.55,
        color,
      });
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const state = stateRef.current;
      const map = getMapById(state.mapId);
      const geometries = getMapGeometry(map.id);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { scale, offsetX, offsetY, width, height, isPortrait } =
        transformRef.current;

      const logicalW = isPortrait ? MAP_HEIGHT : MAP_WIDTH;
      const logicalH = isPortrait ? MAP_WIDTH : MAP_HEIGHT;

      // Adaptive boost so badges and numbers stay crisp & thumb-friendly on phones
      const uiBoost = scale < 0.72 ? Math.min(1.32, 0.78 / Math.max(0.45, scale)) : 1;

      // Consume queued gameplay events to spawn particles, popups, camera shake & sound
      const queued = eventsQueueRef.current;
      if (queued.length > 0) {
        for (const ev of queued) {
          const palette = FACTION_PALETTES[ev.owner];
          if (ev.type === "capture") {
            const isMine = ev.owner === playerFactionRef.current;
            const targetGeo =
              ev.targetId !== undefined ? geometries[ev.targetId] : undefined;

            spawnParticles(ev.x, ev.y, palette.border, isMine ? 32 : 20, 1.45);
            spawnParticles(ev.x, ev.y, "#ffffff", 10, 1.1);
            spawnRipple(ev.x, ev.y, palette.border, 110);
            spawnRipple(ev.x, ev.y, "#ffffff", 72);

            if (ev.targetId !== undefined) {
              territoryFlashRef.current.set(ev.targetId, 1);
            }

            // Micro screen shake for tactile impact
            shakeRef.current = Math.min(8, shakeRef.current + (isMine ? 5.5 : 2.8));

            let combo = 1;
            if (isMine) {
              if (now - comboRef.current.lastCaptureAt < 5000) {
                comboRef.current.count += 1;
              } else {
                comboRef.current.count = 1;
              }
              comboRef.current.lastCaptureAt = now;
              combo = comboRef.current.count;

              const label =
                combo >= 3
                  ? `${toPersianNum(combo)}× توقف‌ناپذیر!`
                  : combo === 2
                    ? "۲× کمبو!"
                    : targetGeo?.kind === "capital"
                      ? "★ فتح پایتخت!"
                      : "تسخیر شد!";

              popupsRef.current.push({
                x: ev.x,
                y: ev.y - 26,
                text: label,
                color: combo >= 2 || targetGeo?.kind === "capital" ? "#fde047" : palette.border,
                life: 1.05,
                maxLife: 1.05,
                scale: combo >= 2 ? 1.25 : 1.05,
              });
            }

            soundEngine.playCapture(isMine, combo);
          } else if (ev.type === "clash") {
            spawnParticles(ev.x, ev.y, "#fde047", 9, 1.05);
            spawnParticles(ev.x, ev.y, "#fb923c", 4, 0.8);
            shakeRef.current = Math.min(4, shakeRef.current + 1.1);
            if (ev.targetId !== undefined) {
              territoryFlashRef.current.set(
                ev.targetId,
                Math.max(territoryFlashRef.current.get(ev.targetId) ?? 0, 0.35)
              );
            }
            if ((ev.amount ?? 0) >= 4) {
              soundEngine.playClash();
            }
          } else if (ev.type === "reinforce") {
            spawnRipple(ev.x, ev.y, palette.unit, 52);
            if (ev.owner === playerFactionRef.current && (ev.amount ?? 0) >= 4) {
              popupsRef.current.push({
                x: ev.x,
                y: ev.y - 22,
                text: `+${toPersianNum(ev.amount ?? 0)}`,
                color: "#6ee7b7",
                life: 0.7,
                maxLife: 0.7,
                scale: 0.95,
              });
            }
          } else if (ev.type === "launch") {
            spawnParticles(ev.x, ev.y, palette.unit, 6, 0.7);
          }
        }
        queued.length = 0;
      }

      // Decay territory flash timers & camera micro-shake smoothly
      if (shakeRef.current > 0.05) {
        shakeRef.current *= Math.pow(0.001, dt);
      } else {
        shakeRef.current = 0;
      }
      for (const [tid, val] of territoryFlashRef.current.entries()) {
        const nextVal = val - dt * 3.2;
        if (nextVal <= 0) {
          territoryFlashRef.current.delete(tid);
        } else {
          territoryFlashRef.current.set(tid, nextVal);
        }
      }

      // Remove sources no longer owned by player
      const inter = interactionRef.current;
      if (inter.selectedSources.length > 0) {
        inter.selectedSources = inter.selectedSources.filter(
          (id) => state.territories[id]?.owner === playerFactionRef.current
        );
      }

      // Reset transform & paint deep nautical ocean backdrop
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const oceanGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        24,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
      );
      oceanGrad.addColorStop(0, "#0f2744");
      oceanGrad.addColorStop(0.55, "#09182e");
      oceanGrad.addColorStop(1, "#050d1a");
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, 0, width, height);

      // Switch to projected map display coordinates with subtle damped micro-shake
      const shakeX =
        shakeRef.current > 0 ? (Math.random() - 0.5) * 2 * shakeRef.current : 0;
      const shakeY =
        shakeRef.current > 0 ? (Math.random() - 0.5) * 2 * shakeRef.current : 0;
      ctx.translate(offsetX + shakeX, offsetY + shakeY);
      ctx.scale(scale, scale);

      // Subtle nautical latitude/longitude grid
      ctx.save();
      ctx.strokeStyle = "rgba(125, 211, 252, 0.05)";
      ctx.lineWidth = 1;
      for (let gx = 60; gx < logicalW; gx += 60) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, logicalH);
        ctx.stroke();
      }
      for (let gy = 60; gy < logicalH; gy += 60) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(logicalW, gy);
        ctx.stroke();
      }
      ctx.restore();

      // Pre-project territory polygons & centers for this frame
      const projected = geometries.map((geo) => ({
        geo,
        center: projectPoint({ x: geo.x, y: geo.y }, isPortrait),
        poly: projectPolygon(geo.polygon, isPortrait),
      }));

      // Pass 1: Animated breathing shallow-water turquoise coastal waves around landmasses
      const waveBreath = 0.5 + 0.5 * Math.sin(now * 0.0024);
      ctx.save();
      for (const item of projected) {
        traceRoundedPolygon(ctx, item.poly, 10);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.09 + waveBreath * 0.08).toFixed(3)})`;
        ctx.lineWidth = 18 + waveBreath * 8;
        ctx.lineJoin = "round";
        ctx.stroke();

        ctx.strokeStyle = `rgba(125, 211, 252, ${(0.15 + (1 - waveBreath) * 0.1).toFixed(3)})`;
        ctx.lineWidth = 7 + (1 - waveBreath) * 3;
        ctx.stroke();
      }
      ctx.restore();

      // Pass 2: Strategic sea-lanes / road connectors between nearby provinces
      ctx.save();
      ctx.setLineDash([5, 8]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const a = projected[i].center;
          const b = projected[j].center;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 240) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0065);

      // Pass 3: Render each realistic 3D province polygon with elevation contours & badges
      for (let i = 0; i < projected.length; i++) {
        const { geo, center, poly } = projected[i];
        const tState = state.territories[i];
        if (!tState) continue;

        const palette = FACTION_PALETTES[tState.owner];
        const isSelected = inter.selectedSources.includes(geo.id);
        const isHovered = inter.hoveredId === geo.id;
        const isTargetHover =
          isHovered &&
          inter.selectedSources.length > 0 &&
          !(
            inter.selectedSources.length === 1 &&
            inter.selectedSources[0] === geo.id
          );

        // 3a. Layered 3D coastal cliff extrusion shadow
        ctx.save();
        ctx.translate(0, 8);
        traceRoundedPolygon(ctx, poly, 10);
        ctx.fillStyle = "rgba(2, 6, 23, 0.82)";
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(0, 4);
        traceRoundedPolygon(ctx, poly, 10);
        ctx.fillStyle = palette.fillDark;
        ctx.fill();
        ctx.restore();

        // 3b. Main landmass terrain fill with radial lighting & elastic capture flash
        const flashIntensity = territoryFlashRef.current.get(geo.id) ?? 0;
        const bounceScale = flashIntensity > 0 ? 1 + Math.sin(flashIntensity * Math.PI) * 0.055 : 1;

        ctx.save();
        if (bounceScale !== 1) {
          ctx.translate(center.x, center.y);
          ctx.scale(bounceScale, bounceScale);
          ctx.translate(-center.x, -center.y);
        }
        traceRoundedPolygon(ctx, poly, 10);
        const grad = ctx.createRadialGradient(
          center.x - 18,
          center.y - 22,
          8,
          center.x,
          center.y,
          geo.radius * 1.18
        );
        grad.addColorStop(0, palette.fillLight);
        grad.addColorStop(0.55, palette.fill);
        grad.addColorStop(1, palette.fillDark);
        ctx.fillStyle = grad;
        ctx.fill();

        if (flashIntensity > 0) {
          ctx.fillStyle = `rgba(255, 255, 255, ${(flashIntensity * 0.42).toFixed(3)})`;
          ctx.fill();
        }

        // Clipped topographic elevation contour lines inside territory
        ctx.save();
        ctx.clip();

        ctx.strokeStyle = "rgba(255, 255, 255, 0.085)";
        ctx.lineWidth = 1.25;
        for (let ring = 1; ring <= 2; ring++) {
          ctx.beginPath();
          ctx.ellipse(
            center.x - 4 * ring,
            center.y - 3 * ring,
            geo.radius * (0.38 + ring * 0.22),
            geo.radius * (0.3 + ring * 0.2),
            (geo.id % 5) * 0.4,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }

        // Subtle overhead terrain lighting gradient
        const sheen = ctx.createLinearGradient(
          center.x,
          center.y - geo.radius,
          center.x,
          center.y + geo.radius
        );
        sheen.addColorStop(0, "rgba(255, 255, 255, 0.18)");
        sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.0)");
        sheen.addColorStop(1, "rgba(0, 0, 0, 0.2)");
        ctx.fillStyle = sheen;
        ctx.fillRect(
          center.x - geo.radius - 10,
          center.y - geo.radius - 10,
          (geo.radius + 10) * 2,
          (geo.radius + 10) * 2
        );
        ctx.restore();

        // Re-trace the province outline before stroking its geopolitical border
        traceRoundedPolygon(ctx, poly, 10);
        ctx.lineWidth = isSelected ? 4 : isTargetHover ? 3.5 : 2.2;
        if (isSelected) {
          ctx.shadowColor = palette.border;
          ctx.shadowBlur = 18 + pulse * 8;
          ctx.strokeStyle = "#ffffff";
        } else if (isTargetHover) {
          const isFriendlyTarget = tState.owner === playerFactionRef.current;
          const ringColor = isFriendlyTarget ? "#34d399" : "#fb7185";
          ctx.shadowColor = ringColor;
          ctx.shadowBlur = 18;
          ctx.strokeStyle = ringColor;
        } else {
          ctx.strokeStyle = palette.border;
        }
        ctx.stroke();
        ctx.restore();

        // 3c. Upright tactical hub medallion + capacity arc + troop counter
        const baseHubR =
          geo.kind === "capital" ? 28 : geo.kind === "fortress" ? 25 : 23;
        const hubR = baseHubR * uiBoost;
        const fillRatio = Math.min(1, tState.troops / geo.maxTroops);

        ctx.save();
        ctx.beginPath();
        ctx.arc(center.x, center.y, hubR, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(6, 11, 22, 0.88)";
        ctx.fill();

        // Capacity background track
        ctx.beginPath();
        ctx.arc(center.x, center.y, hubR + 2.6, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // Capacity fill arc
        if (tState.owner !== "neutral") {
          ctx.beginPath();
          ctx.arc(
            center.x,
            center.y,
            hubR + 2.6,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * fillRatio
          );
          ctx.strokeStyle =
            tState.troops >= geo.maxTroops ? "#fde047" : palette.border;
          ctx.lineWidth = 3.4;
          ctx.lineCap = "round";
          ctx.stroke();
        }

        // Upright crown / fortress landmark icon above medallion
        if (geo.kind === "capital") {
          drawCrownIcon(
            ctx,
            center.x,
            center.y - hubR - 11 * uiBoost,
            "#fbbf24",
            uiBoost
          );
        } else if (geo.kind === "fortress") {
          drawFortressIcon(
            ctx,
            center.x,
            center.y - hubR - 10 * uiBoost,
            "#e2e8f0",
            uiBoost
          );
        }

        // Bold Vazirmatn Persian troop count
        const fontSize = Math.round((geo.kind === "capital" ? 22 : 19) * uiBoost);
        ctx.fillStyle = palette.text;
        ctx.font = `800 ${fontSize}px ${resolvedFontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(toPersianNum(tState.troops), center.x, center.y + 1);
        ctx.restore();

        // Pulsing selection halo around chosen sources
        if (isSelected) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(center.x, center.y, hubR + 9 + pulse * 4, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
          ctx.lineWidth = 2.6;
          ctx.setLineDash([7, 5]);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Pass 4: Active marching troop packets with directional chevron formations
      for (const packet of state.marches) {
        if (packet.delayTicks > 0 || packet.troops <= 0) continue;
        const fromItem = projected[packet.fromId];
        const toItem = projected[packet.toId];
        if (!fromItem || !toItem) continue;

        const p = Math.max(0, Math.min(1, packet.progress));
        const dx = toItem.center.x - fromItem.center.x;
        const dy = toItem.center.y - fromItem.center.y;
        const angle = Math.atan2(dy, dx);
        const cx = fromItem.center.x + dx * p;
        const cy = fromItem.center.y + dy * p;
        const palette = FACTION_PALETTES[packet.owner];

        // Luminous motion wake trail
        const trailP = Math.max(0, p - 0.1);
        const tx = fromItem.center.x + dx * trailP;
        const ty = fromItem.center.y + dy * trailP;
        ctx.save();
        const trailGrad = ctx.createLinearGradient(tx, ty, cx, cy);
        trailGrad.addColorStop(0, "rgba(255,255,255,0)");
        trailGrad.addColorStop(1, palette.glow);
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = Math.min(11, 4.5 + packet.troops * 0.45);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(cx, cy);
        ctx.stroke();

        // Directional chevron soldier formation
        const unitVisuals = Math.min(7, Math.max(2, Math.ceil(packet.troops / 2)));
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        for (let u = 0; u < unitVisuals; u++) {
          const row = Math.floor(u / 2);
          const side = u === 0 ? 0 : u % 2 === 1 ? -1 : 1;
          const ox = -row * 6;
          const oy = side * (row * 4.4 + 2.4);

          ctx.beginPath();
          ctx.moveTo(ox + 5.5, oy);
          ctx.lineTo(ox - 3.5, oy - 3.6);
          ctx.lineTo(ox - 1.5, oy);
          ctx.lineTo(ox - 3.5, oy + 3.6);
          ctx.closePath();
          ctx.fillStyle = palette.fillLight;
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        }
        ctx.restore();

        // Upright troop count pill above wave
        const badgeR = 11.5 * uiBoost;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy - 15 * uiBoost, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = palette.badgeBg;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = palette.border;
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = `800 ${Math.round(12 * uiBoost)}px ${resolvedFontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(toPersianNum(packet.troops), cx, cy - 14.5 * uiBoost);
        ctx.restore();
      }

      // Pass 5: Capture & reinforcement ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rip = ripplesRef.current[i];
        rip.life -= dt;
        if (rip.life <= 0) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        const progress = 1 - rip.life / rip.maxLife;
        const r = rip.radius + (rip.maxRadius - rip.radius) * progress;
        const rp = projectPoint({ x: rip.x, y: rip.y }, isPortrait);
        ctx.save();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = rip.color;
        ctx.globalAlpha = (1 - progress) * 0.85;
        ctx.lineWidth = 3.5 * (1 - progress) + 1;
        ctx.stroke();
        ctx.restore();
      }

      // Pass 6: Combat & capture spark particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        const pp = projectPoint({ x: pt.x, y: pt.y }, isPortrait);
        ctx.save();
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Pass 6b: Floating dopamine combat & combo popups
      for (let i = popupsRef.current.length - 1; i >= 0; i--) {
        const pop = popupsRef.current[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          popupsRef.current.splice(i, 1);
          continue;
        }
        const progress = 1 - pop.life / pop.maxLife;
        const pos = projectPoint({ x: pop.x, y: pop.y }, isPortrait);
        const riseY = pos.y - progress * 44;
        const alpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = `900 ${Math.round(17 * pop.scale * uiBoost)}px ${resolvedFontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(2, 6, 23, 0.95)";
        ctx.shadowBlur = 8;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(2, 6, 23, 0.9)";
        ctx.strokeText(pop.text, pos.x, riseY);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pos.x, riseY);
        ctx.restore();
      }

      // Pass 7: Live targeting arrows & troop dispatch preview badge
      if (interactiveRef.current && inter.selectedSources.length > 0) {
        const snappedItem =
          inter.hoveredId !== null ? projected[inter.hoveredId] : null;
        const endPoint =
          inter.isDragging && !snappedItem
            ? projectPoint(inter.pointerMapPos, isPortrait)
            : snappedItem
              ? snappedItem.center
              : null;

        if (endPoint) {
          const isFriendlyTarget =
            snappedItem !== null &&
            state.territories[snappedItem.geo.id]?.owner ===
              playerFactionRef.current;
          const arrowColor =
            snappedItem === null
              ? "#38bdf8"
              : isFriendlyTarget
                ? "#34d399"
                : "#fb7185";

          const effectiveRatio = inter.shiftOrRightClick
            ? 0.5
            : sendRatioRef.current;
          let previewTroops = 0;

          for (const srcId of inter.selectedSources) {
            if (snappedItem && srcId === snappedItem.geo.id) continue;
            const srcItem = projected[srcId];
            const srcState = state.territories[srcId];
            if (!srcItem || !srcState) continue;

            const avail = Math.max(0, srcState.troops - 1);
            if (avail > 0) {
              previewTroops += Math.max(1, Math.floor(avail * effectiveRatio));
            }

            const dx = endPoint.x - srcItem.center.x;
            const dy = endPoint.y - srcItem.center.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 18) continue;

            const ux = dx / dist;
            const uy = dy / dist;
            const startX = srcItem.center.x + ux * (28 * uiBoost);
            const startY = srcItem.center.y + uy * (28 * uiBoost);
            const stopX = endPoint.x - ux * (snappedItem ? 30 * uiBoost : 8);
            const stopY = endPoint.y - uy * (snappedItem ? 30 * uiBoost : 8);

            ctx.save();
            ctx.strokeStyle = arrowColor;
            ctx.lineWidth = 4.5;
            ctx.lineCap = "round";
            ctx.setLineDash([11, 8]);
            ctx.lineDashOffset = -(now * 0.065);
            ctx.shadowColor = arrowColor;
            ctx.shadowBlur = 12;

            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(stopX, stopY);
            ctx.stroke();

            // Arrowhead tip
            const headLen = 14 * uiBoost;
            const angle = Math.atan2(dy, dx);
            ctx.setLineDash([]);
            ctx.fillStyle = arrowColor;
            ctx.beginPath();
            ctx.moveTo(stopX, stopY);
            ctx.lineTo(
              stopX - headLen * Math.cos(angle - Math.PI / 6),
              stopY - headLen * Math.sin(angle - Math.PI / 6)
            );
            ctx.lineTo(
              stopX - headLen * Math.cos(angle + Math.PI / 6),
              stopY - headLen * Math.sin(angle + Math.PI / 6)
            );
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          if (previewTroops > 0) {
            const bx = endPoint.x;
            const by = Math.max(24, endPoint.y - 46 * uiBoost);
            const pw = 66 * uiBoost;
            const ph = 28 * uiBoost;
            ctx.save();
            ctx.fillStyle = "rgba(6, 11, 22, 0.94)";
            ctx.strokeStyle = arrowColor;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.roundRect(bx - pw / 2, by - ph / 2, pw, ph, ph / 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.font = `800 ${Math.round(14 * uiBoost)}px ${resolvedFontFamily}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const prefix = snappedItem && isFriendlyTarget ? "+" : "⚔ ";
            ctx.fillText(`${prefix}${toPersianNum(previewTroops)}`, bx, by + 1);
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    renderFrame(performance.now());
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [stateRef, eventsQueueRef]);

  // Exact inverse projection from screen pointer coordinates back to logical 1000 x 620 map space
  const clientToMap = (clientX: number, clientY: number): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const { scale, offsetX, offsetY, isPortrait } = transformRef.current;
    const dx = (clientX - rect.left - offsetX) / scale;
    const dy = (clientY - rect.top - offsetY) / scale;
    if (!isPortrait) {
      return { x: dx, y: dy };
    }
    return { x: MAP_WIDTH - dy, y: dx };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactiveRef.current) return;
    if (e.button !== 0 && e.button !== 2) return;

    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    }

    const pt = clientToMap(e.clientX, e.clientY);
    const state = stateRef.current;
    const geometries = getMapGeometry(state.mapId);
    const hit: TerritoryGeometry | null = findTerritoryAtPoint(geometries, pt);
    const inter = interactionRef.current;
    const myFaction = playerFactionRef.current;

    inter.pointerMapPos = pt;
    inter.startPoint = pt;
    inter.hoveredId = hit ? hit.id : null;
    inter.hasMovedSignificantly = false;
    inter.shiftOrRightClick = e.shiftKey || e.button === 2;

    const now = performance.now();

    if (hit && state.territories[hit.id]?.owner === myFaction) {
      // Double-tap on a friendly territory selects all owned territories
      if (inter.lastTapId === hit.id && now - inter.lastTapTime < 330) {
        const allOwned = state.territories
          .filter((t) => t.owner === myFaction && t.troops > 1)
          .map((t) => t.id);
        inter.selectedSources = allOwned.length > 0 ? allOwned : [hit.id];
        inter.lastTapId = null;
        soundEngine.playSelect();
      } else {
        const hadExisting =
          inter.selectedSources.length > 0 &&
          !inter.selectedSources.includes(hit.id);

        if (!hadExisting) {
          inter.selectedSources = [hit.id];
          soundEngine.playSelect();
        }
        inter.lastTapId = hit.id;
        inter.lastTapTime = now;
      }

      inter.isDragging = true;
      inter.pointerId = e.pointerId;
      inter.dragStartedOnSource = true;
    } else if (hit && inter.selectedSources.length > 0) {
      const ratio = inter.shiftOrRightClick ? 0.5 : sendRatioRef.current;
      onDispatchRef.current([...inter.selectedSources], hit.id, ratio);
      soundEngine.playLaunch();
      inter.selectedSources = [];
      inter.isDragging = false;
      inter.pointerId = null;
    } else {
      inter.selectedSources = [];
      inter.isDragging = false;
      inter.pointerId = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactiveRef.current) return;

    const pt = clientToMap(e.clientX, e.clientY);
    const state = stateRef.current;
    const geometries = getMapGeometry(state.mapId);
    const hit = findTerritoryAtPoint(geometries, pt);
    const inter = interactionRef.current;

    inter.pointerMapPos = pt;
    inter.hoveredId = hit ? hit.id : null;

    if (!inter.isDragging || inter.pointerId !== e.pointerId) return;

    if (
      Math.hypot(pt.x - inter.startPoint.x, pt.y - inter.startPoint.y) > 14
    ) {
      inter.hasMovedSignificantly = true;
    }

    // Chain multi-select while dragging across additional owned provinces
    if (
      hit &&
      inter.hasMovedSignificantly &&
      state.territories[hit.id]?.owner === playerFactionRef.current &&
      !inter.selectedSources.includes(hit.id)
    ) {
      inter.selectedSources.push(hit.id);
      soundEngine.playSelect();
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const inter = interactionRef.current;
    if (!inter.isDragging || inter.pointerId !== e.pointerId) return;

    const pt = clientToMap(e.clientX, e.clientY);
    const state = stateRef.current;
    const geometries = getMapGeometry(state.mapId);
    const hit = findTerritoryAtPoint(geometries, pt);
    const ratio = inter.shiftOrRightClick ? 0.5 : sendRatioRef.current;

    if (hit && inter.selectedSources.length > 0) {
      const validSources = inter.selectedSources.filter((id) => id !== hit.id);
      if (validSources.length > 0) {
        onDispatchRef.current(validSources, hit.id, ratio);
        soundEngine.playLaunch();
        inter.selectedSources = [];
      } else if (inter.hasMovedSignificantly) {
        inter.selectedSources = [];
      }
    } else if (inter.hasMovedSignificantly) {
      inter.selectedSources = [];
    }

    inter.isDragging = false;
    inter.pointerId = null;
    inter.dragStartedOnSource = false;
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full select-none overflow-hidden rounded-2xl border border-sky-400/20 bg-[#050d1a] shadow-[0_0_45px_rgba(2,132,199,0.16)]"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onContextMenu={(e) => e.preventDefault()}
        className="block w-full h-full touch-none cursor-crosshair"
      />
    </div>
  );
}
