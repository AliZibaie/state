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
      className={`group relative flex flex-col overflow-hidden rounded-xl border text-right transition-all duration-200 cursor-pointer ${
        selected
          ? "border-sky-400 bg-sky-950/40 shadow-[0_0_24px_rgba(56,189,248,0.22)] scale-[1.01]"
          : "border-slate-700/70 bg-slate-900/60 hover:border-slate-500/80 hover:bg-slate-800/60"
      }`}
    >
      {/* Mini SVG preview of actual Voronoi territory shapes */}
      <div className="relative h-28 w-full bg-[#060d1c] p-2 overflow-hidden">
        <svg
          viewBox={`0 0 ${map.width} ${map.height}`}
          className="w-full h-full"
          preserveAspectRatio="xMidYMid meet"
        >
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
                  fill={palette.fill}
                  fillOpacity={owner === "neutral" ? 0.55 : 0.92}
                  stroke={palette.border}
                  strokeWidth={5}
                  strokeLinejoin="round"
                />
                {geo.kind === "capital" && (
                  <circle
                    cx={geo.x}
                    cy={geo.y}
                    r={14}
                    fill="#fbbf24"
                    stroke="#060d1c"
                    strokeWidth={4}
                  />
                )}
              </g>
            );
          })}
        </svg>

        <span className="absolute top-2 left-2 rounded-md bg-slate-950/85 border border-slate-700/80 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
          {map.difficultyTagFa}
        </span>

        {map.supportsFfa && (
          <span className="absolute bottom-2 left-2 rounded-md bg-emerald-950/85 border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
            ۴ نفره
          </span>
        )}
      </div>

      <div className="p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-slate-100 group-hover:text-white">
            {map.nameFa}
          </span>
          <span className="text-[11px] text-slate-400">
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
