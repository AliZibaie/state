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

interface GameCanvasProps {
  stateRef: React.MutableRefObject<GameState>;
  eventsQueueRef: React.MutableRefObject<GameEvent[]>;
  playerFaction: Exclude<FactionId, "neutral">;
  sendRatio: number;
  interactive: boolean;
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
 * Draws a closed polygon path with subtly rounded corners so Voronoi territories
 * look like smooth stylized islands/provinces.
 */
function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  cornerRadius = 11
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
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-8, 4);
  ctx.lineTo(-9, -4);
  ctx.lineTo(-4, 0);
  ctx.lineTo(0, -6);
  ctx.lineTo(4, 0);
  ctx.lineTo(9, -4);
  ctx.lineTo(8, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFortressIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-7, -4);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, -1);
  ctx.lineTo(-2, -1);
  ctx.lineTo(-2, -4);
  ctx.lineTo(2, -4);
  ctx.lineTo(2, -1);
  ctx.lineTo(4, -1);
  ctx.lineTo(4, -4);
  ctx.lineTo(7, -4);
  ctx.lineTo(7, 4);
  ctx.lineTo(-7, 4);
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
  onDispatch,
}: GameCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Store latest props inside refs so the 60fps canvas loop never restarts
  const sendRatioRef = useRef(sendRatio);
  sendRatioRef.current = sendRatio;
  const playerFactionRef = useRef(playerFaction);
  playerFactionRef.current = playerFaction;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const onDispatchRef = useRef(onDispatch);
  onDispatchRef.current = onDispatch;

  // Pointer interaction state stored outside React state for zero-latency responsiveness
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
  const transformRef = useRef<{
    scale: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  }>({ scale: 1, offsetX: 0, offsetY: 0, width: MAP_WIDTH, height: MAP_HEIGHT });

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

  // Main high-DPI resize + 60fps animation render loop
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
      const cssW = Math.max(300, rect.width);
      const cssH = Math.max(220, rect.height);

      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);

      const scaleX = cssW / MAP_WIDTH;
      const scaleY = cssH / MAP_HEIGHT;
      const scale = Math.min(scaleX, scaleY);
      const offsetX = (cssW - MAP_WIDTH * scale) * 0.5;
      const offsetY = (cssH - MAP_HEIGHT * scale) * 0.5;

      transformRef.current = {
        scale,
        offsetX,
        offsetY,
        width: cssW,
        height: cssH,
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
          size: 2 + Math.random() * 3.2,
          color,
        });
      }
    };

    const spawnRipple = (x: number, y: number, color: string, maxRadius = 84) => {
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
      const { scale, offsetX, offsetY, width, height } = transformRef.current;

      // Consume queued gameplay events to spawn particles & sound effects
      const queued = eventsQueueRef.current;
      if (queued.length > 0) {
        for (const ev of queued) {
          const palette = FACTION_PALETTES[ev.owner];
          if (ev.type === "capture") {
            spawnParticles(ev.x, ev.y, palette.border, 22, 1.25);
            spawnRipple(ev.x, ev.y, palette.border, 95);
            soundEngine.playCapture(ev.owner === playerFactionRef.current);
          } else if (ev.type === "clash") {
            spawnParticles(ev.x, ev.y, "#fde047", 7, 0.85);
          } else if (ev.type === "reinforce") {
            spawnRipple(ev.x, ev.y, palette.unit, 46);
          } else if (ev.type === "launch") {
            spawnParticles(ev.x, ev.y, palette.unit, 5, 0.65);
          }
        }
        queued.length = 0;
      }

      // Drop selected sources that are no longer owned by player
      const inter = interactionRef.current;
      if (inter.selectedSources.length > 0) {
        inter.selectedSources = inter.selectedSources.filter(
          (id) => state.territories[id]?.owner === playerFactionRef.current
        );
      }

      // Reset transform & clear background
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Deep ocean radial canvas backdrop
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      bgGrad.addColorStop(0, "#0d1b33");
      bgGrad.addColorStop(0.6, "#081122");
      bgGrad.addColorStop(1, "#050a14");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Switch to logical map coordinates (1000 x 620)
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // Subtle tactical grid & radar rings in water
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.055)";
      ctx.lineWidth = 1;
      for (let gx = 50; gx < MAP_WIDTH; gx += 50) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, MAP_HEIGHT);
        ctx.stroke();
      }
      for (let gy = 50; gy < MAP_HEIGHT; gy += 50) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(MAP_WIDTH, gy);
        ctx.stroke();
      }
      ctx.restore();

      // Subtle sea-lane connectors between nearby provinces for strategic readability
      ctx.save();
      ctx.setLineDash([4, 8]);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      for (let i = 0; i < geometries.length; i++) {
        for (let j = i + 1; j < geometries.length; j++) {
          const a = geometries[i];
          const b = geometries[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 235) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0065);

      // Render each territory polygon (extruded landmass + inner gradient + border + badge)
      for (let i = 0; i < geometries.length; i++) {
        const geo: TerritoryGeometry = geometries[i];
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

        // 1. Extruded dark coastline shadow beneath polygon
        ctx.save();
        ctx.translate(0, 6);
        traceRoundedPolygon(ctx, geo.polygon, 12);
        ctx.fillStyle = "rgba(2, 6, 23, 0.72)";
        ctx.fill();
        ctx.restore();

        // 2. Main territory fill with radial lighting
        ctx.save();
        traceRoundedPolygon(ctx, geo.polygon, 12);
        const grad = ctx.createRadialGradient(
          geo.x - 16,
          geo.y - 18,
          6,
          geo.x,
          geo.y,
          geo.radius * 1.15
        );
        grad.addColorStop(0, palette.fill);
        grad.addColorStop(1, palette.fillDark);
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle inner rim highlight
        ctx.lineWidth = isSelected ? 3.5 : isTargetHover ? 3.2 : 2;
        if (isSelected) {
          ctx.shadowColor = palette.border;
          ctx.shadowBlur = 16 + pulse * 8;
          ctx.strokeStyle = "#ffffff";
        } else if (isTargetHover) {
          const isFriendlyTarget = tState.owner === playerFactionRef.current;
          const ringColor = isFriendlyTarget ? "#34d399" : "#fb7185";
          ctx.shadowColor = ringColor;
          ctx.shadowBlur = 16;
          ctx.strokeStyle = ringColor;
        } else {
          ctx.strokeStyle = palette.border;
        }
        ctx.stroke();

        // Subtle gloss overlay on upper polygon edge
        ctx.clip();
        const gloss = ctx.createLinearGradient(
          geo.x,
          geo.y - geo.radius,
          geo.x,
          geo.y + geo.radius
        );
        gloss.addColorStop(0, "rgba(255, 255, 255, 0.16)");
        gloss.addColorStop(0.45, "rgba(255, 255, 255, 0.02)");
        gloss.addColorStop(1, "rgba(0, 0, 0, 0.16)");
        ctx.fillStyle = gloss;
        ctx.fillRect(
          geo.x - geo.radius,
          geo.y - geo.radius,
          geo.radius * 2,
          geo.radius * 2
        );
        ctx.restore();

        // 3. Central tactical hub circle + capacity progress arc
        const hubR = geo.kind === "capital" ? 28 : geo.kind === "fortress" ? 25 : 23;
        const fillRatio = Math.min(1, tState.troops / geo.maxTroops);

        ctx.save();
        // Dark medallion base
        ctx.beginPath();
        ctx.arc(geo.x, geo.y, hubR, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(6, 11, 22, 0.86)";
        ctx.fill();

        // Capacity track
        ctx.beginPath();
        ctx.arc(geo.x, geo.y, hubR + 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = 3;
        ctx.stroke();

        // Capacity progress arc
        if (tState.owner !== "neutral") {
          ctx.beginPath();
          ctx.arc(
            geo.x,
            geo.y,
            hubR + 2.5,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * fillRatio
          );
          ctx.strokeStyle =
            tState.troops >= geo.maxTroops ? "#fde047" : palette.border;
          ctx.lineWidth = 3.2;
          ctx.lineCap = "round";
          ctx.stroke();
        }

        // Territory kind emblem above center
        if (geo.kind === "capital") {
          drawCrownIcon(ctx, geo.x, geo.y - hubR - 11, "#fbbf24");
        } else if (geo.kind === "fortress") {
          drawFortressIcon(ctx, geo.x, geo.y - hubR - 10, "#cbd5e1");
        }

        // Crisp troop count text
        ctx.fillStyle = palette.text;
        ctx.font = `800 ${geo.kind === "capital" ? 21 : 18}px ${resolvedFontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(toPersianNum(tState.troops), geo.x, geo.y + 1);
        ctx.restore();

        // Pulsing selection halo ring for chosen sources
        if (isSelected) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(geo.x, geo.y, hubR + 9 + pulse * 4, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 5]);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Render active marching troop packets
      for (const packet of state.marches) {
        if (packet.delayTicks > 0 || packet.troops <= 0) continue;
        const fromGeo = geometries[packet.fromId];
        const toGeo = geometries[packet.toId];
        if (!fromGeo || !toGeo) continue;

        const p = Math.max(0, Math.min(1, packet.progress));
        const dx = toGeo.x - fromGeo.x;
        const dy = toGeo.y - fromGeo.y;
        const angle = Math.atan2(dy, dx);
        const cx = fromGeo.x + dx * p;
        const cy = fromGeo.y + dy * p;
        const palette = FACTION_PALETTES[packet.owner];

        // Faint motion trail behind wave
        const trailP = Math.max(0, p - 0.09);
        const tx = fromGeo.x + dx * trailP;
        const ty = fromGeo.y + dy * trailP;
        ctx.save();
        const trailGrad = ctx.createLinearGradient(tx, ty, cx, cy);
        trailGrad.addColorStop(0, "rgba(255,255,255,0)");
        trailGrad.addColorStop(1, palette.glow);
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = Math.min(10, 4 + packet.troops * 0.45);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(cx, cy);
        ctx.stroke();

        // Render compact squad of marching soldier dots in V-formation
        const unitVisuals = Math.min(7, Math.max(2, Math.ceil(packet.troops / 2)));
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        for (let u = 0; u < unitVisuals; u++) {
          const row = Math.floor(u / 2);
          const side = u === 0 ? 0 : u % 2 === 1 ? -1 : 1;
          const ox = -row * 5.2;
          const oy = side * (row * 3.8 + 2.2);

          ctx.beginPath();
          ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
          ctx.fillStyle = palette.fill;
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        }
        ctx.restore();

        // Crisp troop badge on packet
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy - 14, 11, 0, Math.PI * 2);
        ctx.fillStyle = palette.badgeBg;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = palette.border;
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = `800 12px ${resolvedFontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(toPersianNum(packet.troops), cx, cy - 13.5);
        ctx.restore();
      }

      // Render ripples (captures / reinforcements)
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rip = ripplesRef.current[i];
        rip.life -= dt;
        if (rip.life <= 0) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        const progress = 1 - rip.life / rip.maxLife;
        const r = rip.radius + (rip.maxRadius - rip.radius) * progress;
        ctx.save();
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = rip.color;
        ctx.globalAlpha = (1 - progress) * 0.85;
        ctx.lineWidth = 3.5 * (1 - progress) + 1;
        ctx.stroke();
        ctx.restore();
      }

      // Render particles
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
        ctx.save();
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Render live targeting arrows while dragging or hovering with sources selected
      if (interactiveRef.current && inter.selectedSources.length > 0) {
        const snappedTarget =
          inter.hoveredId !== null ? geometries[inter.hoveredId] : null;
        const endPoint =
          inter.isDragging && !snappedTarget
            ? inter.pointerMapPos
            : snappedTarget
              ? { x: snappedTarget.x, y: snappedTarget.y }
              : null;

        if (endPoint) {
          const isFriendlyTarget =
            snappedTarget !== null &&
            state.territories[snappedTarget.id]?.owner ===
              playerFactionRef.current;
          const arrowColor =
            snappedTarget === null
              ? "#38bdf8"
              : isFriendlyTarget
                ? "#34d399"
                : "#fb7185";

          const effectiveRatio = inter.shiftOrRightClick
            ? 0.5
            : sendRatioRef.current;
          let previewTroops = 0;

          for (const srcId of inter.selectedSources) {
            if (snappedTarget && srcId === snappedTarget.id) continue;
            const srcGeo = geometries[srcId];
            const srcState = state.territories[srcId];
            if (!srcGeo || !srcState) continue;

            const avail = Math.max(0, srcState.troops - 1);
            if (avail > 0) {
              previewTroops += Math.max(1, Math.floor(avail * effectiveRatio));
            }

            const dx = endPoint.x - srcGeo.x;
            const dy = endPoint.y - srcGeo.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 18) continue;

            const ux = dx / dist;
            const uy = dy / dist;
            const startX = srcGeo.x + ux * 26;
            const startY = srcGeo.y + uy * 26;
            const stopX = endPoint.x - ux * (snappedTarget ? 28 : 8);
            const stopY = endPoint.y - uy * (snappedTarget ? 28 : 8);

            ctx.save();
            ctx.strokeStyle = arrowColor;
            ctx.lineWidth = 4;
            ctx.lineCap = "round";
            ctx.setLineDash([10, 8]);
            ctx.lineDashOffset = -(now * 0.06);
            ctx.shadowColor = arrowColor;
            ctx.shadowBlur = 10;

            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(stopX, stopY);
            ctx.stroke();

            // Arrowhead tip
            const headLen = 13;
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

          // Floating dispatch preview badge near target
          if (previewTroops > 0) {
            const bx = endPoint.x;
            const by = endPoint.y - 42;
            ctx.save();
            ctx.fillStyle = "rgba(6, 11, 22, 0.92)";
            ctx.strokeStyle = arrowColor;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(bx - 30, by - 13, 60, 26, 13);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.font = `800 14px ${resolvedFontFamily}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const prefix = snappedTarget && isFriendlyTarget ? "+" : "⚔ ";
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

  // Convert client pointer event to logical map coordinates (1000 x 620)
  const clientToMap = (clientX: number, clientY: number): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const { scale, offsetX, offsetY } = transformRef.current;
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale,
    };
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
    const hit = findTerritoryAtPoint(geometries, pt);
    const inter = interactionRef.current;
    const myFaction = playerFactionRef.current;

    inter.pointerMapPos = pt;
    inter.startPoint = pt;
    inter.hoveredId = hit ? hit.id : null;
    inter.hasMovedSignificantly = false;
    inter.shiftOrRightClick = e.shiftKey || e.button === 2;

    const now = performance.now();

    if (hit && state.territories[hit.id]?.owner === myFaction) {
      // Double-tap on a friendly territory selects all friendly territories for rapid rally
      if (inter.lastTapId === hit.id && now - inter.lastTapTime < 320) {
        const allOwned = state.territories
          .filter((t) => t.owner === myFaction && t.troops > 1)
          .map((t) => t.id);
        inter.selectedSources = allOwned.length > 0 ? allOwned : [hit.id];
        inter.lastTapId = null;
        soundEngine.playSelect();
      } else {
        // If user already had another friendly territory selected and tapped a different friendly territory,
        // start a drag from this one while supporting click-to-reinforce on pointerUp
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
      // Click-to-attack from already selected source(s)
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

    // Chain multi-select: sweeping across additional friendly states adds them to the attack wave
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
        // Released back onto the sole starting territory after dragging away
        inter.selectedSources = [];
      }
      // If user only clicked without dragging, keep source selected for click-to-attack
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
      className="relative w-full h-full select-none overflow-hidden rounded-2xl border border-slate-700/60 bg-[#050a14] shadow-2xl"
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
