"use client";

import React from "react";
import { FACTION_PALETTES, getMapGeometry } from "@/lib/game/maps";
import type { MapDefinition } from "@/lib/game/types";

interface MapPreviewCardProps {
  map: MapDefinition;
  selected: boolean;
  showFfaPreview?: boolean;
  onSelect: () => void;
}

export default function MapPreviewCard({
  map,
  selected,
  showFfaPreview = false,
  onSelect,
}: MapPreviewCardProps) {
  const geometries = getMapGeometry(map.id);
  const useFfa = showFfaPreview && map.supportsFfa;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border text-right transition-all duration-200 cursor-pointer ${
        selected
          ? "border-sky-400 bg-gradient-to-b from-sky-950/60 to-slate-900/90 shadow-[0_0_28px_rgba(56,189,248,0.28)] ring-1 ring-sky-400/40 scale-[1.01]"
          : "border-slate-700/70 bg-slate-900/65 hover:border-slate-500/80 hover:bg-slate-800/70"
      }`}
    >
      {/* Realistic ocean + shallow coastal shelf SVG preview */}
      <div className="relative h-28 sm:h-30 w-full bg-gradient-to-b from-[#0b1f3a] to-[#061124] p-2 overflow-hidden">
        <svg
          viewBox={`0 0 ${map.width} ${map.height}`}
          className="w-full h-full"
          preserveAspectRatio="xMidYMid meet"
        >
          {/* Coastal shallow-water halo */}
          {geometries.map((geo) => {
            const pts = geo.polygon
              .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(" ");
            return (
              <polygon
                key={`halo-${geo.id}`}
                points={pts}
                fill="none"
                stroke="rgba(56, 189, 248, 0.22)"
                strokeWidth={22}
                strokeLinejoin="round"
              />
            );
          })}

          {/* Landmass provinces */}
          {geometries.map((geo, idx) => {
            const bp = map.territories[idx];
            const owner =
              useFfa && bp.ffaOwner ? bp.ffaOwner : bp.initialOwner;
            const palette = FACTION_PALETTES[owner];
            const pts = geo.polygon
              .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(" ");
            return (
              <g key={geo.id}>
                <polygon
                  points={pts}
                  fill={owner === "neutral" ? palette.fill : palette.fillLight}
                  fillOpacity={owner === "neutral" ? 0.68 : 0.94}
                  stroke={palette.border}
                  strokeWidth={5.5}
                  strokeLinejoin="round"
                />
                {geo.kind === "capital" && (
                  <circle
                    cx={geo.x}
                    cy={geo.y}
                    r={16}
                    fill="#fbbf24"
                    stroke="#060d1c"
                    strokeWidth={4}
                  />
                )}
              </g>
            );
          })}
        </svg>

        <span className="absolute top-2 left-2 rounded-lg bg-slate-950/85 border border-sky-400/30 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold text-sky-300 backdrop-blur-sm">
          {map.difficultyTagFa}
        </span>

        {map.supportsFfa && (
          <span className="absolute bottom-2 left-2 rounded-lg bg-emerald-950/90 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
            ۴ نفره
          </span>
        )}
      </div>

      <div className="p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-extrabold text-slate-100 group-hover:text-white truncate">
            {map.nameFa}
          </span>
          <span className="text-[11px] font-semibold text-slate-400 shrink-0">
            {map.territories.length.toLocaleString("fa-IR")} ایالت
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-400 line-clamp-1">
          {map.subtitleFa}
        </p>
      </div>
    </button>
  );
}
