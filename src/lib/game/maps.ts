import type {
  FactionId,
  MapDefinition,
  Point,
  TerritoryGeometry,
  TerritoryKind,
} from "./types";

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 620;

export const TERRITORY_SPECS: Record<
  TerritoryKind,
  { maxTroops: number; regenPerSec: number; labelFa: string }
> = {
  standard: { maxTroops: 55, regenPerSec: 1.35, labelFa: "استان" },
  fortress: { maxTroops: 80, regenPerSec: 1.85, labelFa: "دژ" },
  capital: { maxTroops: 110, regenPerSec: 2.45, labelFa: "پایتخت" },
};

export interface FactionPalette {
  nameFa: string;
  fill: string;
  fillDark: string;
  border: string;
  glow: string;
  badgeBg: string;
  text: string;
  unit: string;
}

export const FACTION_PALETTES: Record<FactionId, FactionPalette> = {
  neutral: {
    nameFa: "بی‌طرف",
    fill: "#475569",
    fillDark: "#334155",
    border: "#64748b",
    glow: "rgba(148, 163, 184, 0.35)",
    badgeBg: "#1e293b",
    text: "#e2e8f0",
    unit: "#cbd5e1",
  },
  p1: {
    nameFa: "آبی فیروزه‌ای",
    fill: "#0ea5e9",
    fillDark: "#0369a1",
    border: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.55)",
    badgeBg: "#082f49",
    text: "#f0f9ff",
    unit: "#7dd3fc",
  },
  p2: {
    nameFa: "قرمز یاقوتی",
    fill: "#f43f5e",
    fillDark: "#be123c",
    border: "#fb7185",
    glow: "rgba(251, 113, 133, 0.55)",
    badgeBg: "#4c0519",
    text: "#fff1f2",
    unit: "#fda4af",
  },
  p3: {
    nameFa: "زمردی",
    fill: "#10b981",
    fillDark: "#047857",
    border: "#34d399",
    glow: "rgba(52, 211, 153, 0.55)",
    badgeBg: "#022c22",
    text: "#ecfdf5",
    unit: "#6ee7b7",
  },
  p4: {
    nameFa: "طلایی کهربایی",
    fill: "#f59e0b",
    fillDark: "#b45309",
    border: "#fbbf24",
    glow: "rgba(251, 191, 36, 0.55)",
    badgeBg: "#451a03",
    text: "#fffbeb",
    unit: "#fde68a",
  },
};

export const MAPS: MapDefinition[] = [
  {
    id: "twin-archipelago",
    nameFa: "مجمع‌الجزایر دوگانه",
    subtitleFa: "نبرد متقارن دو سوی دریا بر سر دژ میانی",
    difficultyTagFa: "کلاسیک",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 140, y: 310, radius: 98, kind: "capital", initialOwner: "p1", initialTroops: 30 },
      { id: 1, x: 255, y: 155, radius: 92, kind: "standard", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 10 },
      { id: 2, x: 255, y: 465, radius: 92, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 3, x: 380, y: 245, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 4, x: 380, y: 375, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 5, x: 500, y: 120, radius: 86, kind: "fortress", initialOwner: "neutral", initialTroops: 22 },
      { id: 6, x: 500, y: 310, radius: 96, kind: "capital", initialOwner: "neutral", initialTroops: 28 },
      { id: 7, x: 500, y: 500, radius: 86, kind: "fortress", initialOwner: "neutral", initialTroops: 22 },
      { id: 8, x: 620, y: 245, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 9, x: 620, y: 375, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 10, x: 745, y: 155, radius: 92, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 11, x: 745, y: 465, radius: 92, kind: "standard", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 10 },
      { id: 12, x: 860, y: 310, radius: 98, kind: "capital", initialOwner: "p2", initialTroops: 30 },
    ],
  },
  {
    id: "central-citadel",
    nameFa: "دژ مرکزی",
    subtitleFa: "حلقه‌ای از استان‌ها پیرامون پایتخت مرکزی",
    difficultyTagFa: "استراتژیک",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 500, y: 310, radius: 102, kind: "capital", initialOwner: "neutral", initialTroops: 34 },
      { id: 1, x: 155, y: 165, radius: 95, kind: "capital", initialOwner: "p1", initialTroops: 30 },
      { id: 2, x: 845, y: 455, radius: 95, kind: "capital", initialOwner: "p2", initialTroops: 30 },
      { id: 3, x: 845, y: 165, radius: 92, kind: "fortress", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 18 },
      { id: 4, x: 155, y: 455, radius: 92, kind: "fortress", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 18 },
      { id: 5, x: 335, y: 130, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 6, x: 665, y: 130, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 7, x: 335, y: 490, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 8, x: 665, y: 490, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 9, x: 265, y: 310, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 10, x: 735, y: 310, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 11, x: 500, y: 120, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 16 },
      { id: 12, x: 500, y: 500, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 16 },
    ],
  },
  {
    id: "strategic-bridges",
    nameFa: "پل‌های استراتژیک",
    subtitleFa: "سه گذرگاه حیاتی میان دو قاره شرقی و غربی",
    difficultyTagFa: "تاکتیکی",
    supportsFfa: false,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 135, y: 205, radius: 94, kind: "capital", initialOwner: "p1", initialTroops: 26 },
      { id: 1, x: 135, y: 415, radius: 94, kind: "fortress", initialOwner: "p1", initialTroops: 14 },
      { id: 2, x: 280, y: 125, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 3, x: 290, y: 310, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 4, x: 280, y: 495, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 5, x: 500, y: 135, radius: 92, kind: "fortress", initialOwner: "neutral", initialTroops: 20 },
      { id: 6, x: 500, y: 310, radius: 95, kind: "capital", initialOwner: "neutral", initialTroops: 26 },
      { id: 7, x: 500, y: 485, radius: 92, kind: "fortress", initialOwner: "neutral", initialTroops: 20 },
      { id: 8, x: 720, y: 125, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 9, x: 710, y: 310, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 10, x: 720, y: 495, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 11, x: 865, y: 205, radius: 94, kind: "fortress", initialOwner: "p2", initialTroops: 14 },
      { id: 12, x: 865, y: 415, radius: 94, kind: "capital", initialOwner: "p2", initialTroops: 26 },
    ],
  },
  {
    id: "continental-clash",
    nameFa: "نبرد قاره‌ها",
    subtitleFa: "نقشه بزرگ ۱۸ استانی برای جنگ‌های نفس‌گیر",
    difficultyTagFa: "حماسی",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 120, y: 140, radius: 88, kind: "capital", initialOwner: "p1", initialTroops: 32 },
      { id: 1, x: 120, y: 480, radius: 88, kind: "fortress", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 16 },
      { id: 2, x: 880, y: 480, radius: 88, kind: "capital", initialOwner: "p2", initialTroops: 32 },
      { id: 3, x: 880, y: 140, radius: 88, kind: "fortress", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 16 },
      { id: 4, x: 255, y: 115, radius: 80, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 5, x: 160, y: 310, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
      { id: 6, x: 255, y: 505, radius: 80, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 7, x: 340, y: 235, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 8, x: 340, y: 385, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 9, x: 500, y: 115, radius: 82, kind: "fortress", initialOwner: "neutral", initialTroops: 20 },
      { id: 10, x: 500, y: 245, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 18 },
      { id: 11, x: 500, y: 375, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 18 },
      { id: 12, x: 500, y: 505, radius: 82, kind: "fortress", initialOwner: "neutral", initialTroops: 20 },
      { id: 13, x: 660, y: 235, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 14, x: 660, y: 385, radius: 82, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 15, x: 745, y: 115, radius: 80, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 16, x: 840, y: 310, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
      { id: 17, x: 745, y: 505, radius: 80, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
    ],
  },
  {
    id: "crescent-bay",
    nameFa: "خلیج هلالی",
    subtitleFa: "حملات سریع دریایی و دور زدن جناح دشمن",
    difficultyTagFa: "پویا",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 165, y: 455, radius: 94, kind: "capital", initialOwner: "p1", initialTroops: 30 },
      { id: 1, x: 835, y: 455, radius: 94, kind: "capital", initialOwner: "p2", initialTroops: 30 },
      { id: 2, x: 150, y: 265, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 3, x: 850, y: 265, radius: 88, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 4, x: 265, y: 135, radius: 90, kind: "fortress", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 16 },
      { id: 5, x: 735, y: 135, radius: 90, kind: "fortress", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 16 },
      { id: 6, x: 500, y: 115, radius: 96, kind: "capital", initialOwner: "neutral", initialTroops: 26 },
      { id: 7, x: 350, y: 315, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 8, x: 650, y: 315, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 9, x: 500, y: 265, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 18 },
      { id: 10, x: 345, y: 495, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 11, x: 655, y: 495, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 12, x: 500, y: 465, radius: 90, kind: "fortress", initialOwner: "neutral", initialTroops: 22 },
    ],
  },
  {
    id: "blitz-arena",
    nameFa: "میدان رعد",
    subtitleFa: "نقشه فشرده و فوق‌العاده سریع برای دوئل‌های برق‌آسا",
    difficultyTagFa: "فوق‌سریع",
    supportsFfa: false,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 185, y: 310, radius: 102, kind: "capital", initialOwner: "p1", initialTroops: 32 },
      { id: 1, x: 815, y: 310, radius: 102, kind: "capital", initialOwner: "p2", initialTroops: 32 },
      { id: 2, x: 345, y: 165, radius: 92, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 3, x: 345, y: 455, radius: 92, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 4, x: 500, y: 150, radius: 92, kind: "fortress", initialOwner: "neutral", initialTroops: 18 },
      { id: 5, x: 500, y: 310, radius: 96, kind: "capital", initialOwner: "neutral", initialTroops: 22 },
      { id: 6, x: 500, y: 470, radius: 92, kind: "fortress", initialOwner: "neutral", initialTroops: 18 },
      { id: 7, x: 655, y: 165, radius: 92, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 8, x: 655, y: 455, radius: 92, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
    ],
  },
];

export function getMapById(mapId: string): MapDefinition {
  return MAPS.find((m) => m.id === mapId) ?? MAPS[0];
}

/**
 * Clips a convex polygon against a half-plane defined by (p - origin) . normal <= 0.
 * Used to construct clean Voronoi-like territory borders without overlaps.
 */
function clipPolygonByHalfPlane(
  polygon: Point[],
  origin: Point,
  normal: Point
): Point[] {
  if (polygon.length === 0) return [];
  const output: Point[] = [];

  const signedDist = (p: Point) =>
    (p.x - origin.x) * normal.x + (p.y - origin.y) * normal.y;

  for (let i = 0; i < polygon.length; i++) {
    const curr = polygon[i];
    const prev = polygon[(i + polygon.length - 1) % polygon.length];
    const currD = signedDist(curr);
    const prevD = signedDist(prev);
    const currInside = currD <= 0;
    const prevInside = prevD <= 0;

    if (currInside !== prevInside) {
      const denom = prevD - currD;
      const t = Math.abs(denom) > 1e-9 ? prevD / denom : 0.5;
      output.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
      });
    }
    if (currInside) {
      output.push(curr);
    }
  }
  return output;
}

/**
 * Generates an organic slightly-varied circular seed polygon around (cx, cy).
 */
function createOrganicSeedPolygon(
  cx: number,
  cy: number,
  radius: number,
  seedId: number
): Point[] {
  const sides = 24;
  const points: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    const wave =
      1 +
      0.045 * Math.sin(angle * 3 + seedId * 1.7) +
      0.03 * Math.cos(angle * 5 - seedId * 2.3);
    const r = radius * wave;
    points.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  return points;
}

const geometryCache = new Map<string, TerritoryGeometry[]>();

/**
 * Computes and caches Voronoi-clipped organic territory polygons for a map.
 */
export function getMapGeometry(mapId: string): TerritoryGeometry[] {
  const cached = geometryCache.get(mapId);
  if (cached) return cached;

  const map = getMapById(mapId);
  const borderGap = 4.5;
  const edgeMargin = 16;

  const geometries: TerritoryGeometry[] = map.territories.map((t) => {
    let poly = createOrganicSeedPolygon(t.x, t.y, t.radius, t.id);

    // Clip against map bounding box so territories stay neatly inside canvas
    poly = clipPolygonByHalfPlane(poly, { x: edgeMargin, y: 0 }, { x: -1, y: 0 });
    poly = clipPolygonByHalfPlane(
      poly,
      { x: map.width - edgeMargin, y: 0 },
      { x: 1, y: 0 }
    );
    poly = clipPolygonByHalfPlane(poly, { x: 0, y: edgeMargin }, { x: 0, y: -1 });
    poly = clipPolygonByHalfPlane(
      poly,
      { x: 0, y: map.height - edgeMargin },
      { x: 0, y: 1 }
    );

    // Clip against perpendicular bisectors with every other territory
    for (const other of map.territories) {
      if (other.id === t.id) continue;
      const dx = other.x - t.x;
      const dy = other.y - t.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-6) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const midX = (t.x + other.x) * 0.5 - nx * borderGap;
      const midY = (t.y + other.y) * 0.5 - ny * borderGap;
      poly = clipPolygonByHalfPlane(poly, { x: midX, y: midY }, { x: nx, y: ny });
    }

    const spec = TERRITORY_SPECS[t.kind];
    return {
      id: t.id,
      x: t.x,
      y: t.y,
      radius: t.radius,
      kind: t.kind,
      polygon: poly,
      maxTroops: spec.maxTroops,
      regenPerSec: spec.regenPerSec,
    };
  });

  geometryCache.set(mapId, geometries);
  return geometries;
}

export function isPointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findTerritoryAtPoint(
  geometries: TerritoryGeometry[],
  point: Point,
  fallbackRadius = 56
): TerritoryGeometry | null {
  for (const geo of geometries) {
    if (isPointInPolygon(point, geo.polygon)) {
      return geo;
    }
  }
  // Touch-friendly fallback for taps slightly outside polygon edge
  let closest: TerritoryGeometry | null = null;
  let minDist = fallbackRadius;
  for (const geo of geometries) {
    const d = Math.hypot(point.x - geo.x, point.y - geo.y);
    if (d < minDist) {
      minDist = d;
      closest = geo;
    }
  }
  return closest;
}
