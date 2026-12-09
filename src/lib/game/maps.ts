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
  fillLight: string;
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
    fill: "#4b5b70",
    fillLight: "#64748b",
    fillDark: "#2d394b",
    border: "#94a3b8",
    glow: "rgba(148, 163, 184, 0.35)",
    badgeBg: "#1e293b",
    text: "#f1f5f9",
    unit: "#cbd5e1",
  },
  p1: {
    nameFa: "آبی فیروزه‌ای",
    fill: "#0284c7",
    fillLight: "#38bdf8",
    fillDark: "#075985",
    border: "#7dd3fc",
    glow: "rgba(56, 189, 248, 0.58)",
    badgeBg: "#082f49",
    text: "#f0f9ff",
    unit: "#bae6fd",
  },
  p2: {
    nameFa: "قرمز یاقوتی",
    fill: "#e11d48",
    fillLight: "#fb7185",
    fillDark: "#9f1239",
    border: "#fda4af",
    glow: "rgba(251, 113, 133, 0.58)",
    badgeBg: "#4c0519",
    text: "#fff1f2",
    unit: "#fecdd3",
  },
  p3: {
    nameFa: "زمردی",
    fill: "#059669",
    fillLight: "#34d399",
    fillDark: "#065f46",
    border: "#6ee7b7",
    glow: "rgba(52, 211, 153, 0.58)",
    badgeBg: "#022c22",
    text: "#ecfdf5",
    unit: "#a7f3d0",
  },
  p4: {
    nameFa: "طلایی کهربایی",
    fill: "#d97706",
    fillLight: "#fbbf24",
    fillDark: "#92400e",
    border: "#fde68a",
    glow: "rgba(251, 191, 36, 0.58)",
    badgeBg: "#451a03",
    text: "#fffbeb",
    unit: "#fef3c7",
  },
};

export const MAPS: MapDefinition[] = [
  {
    id: "persia-gulf",
    nameFa: "فلات ایران و خلیج فارس",
    subtitleFa: "نبرد استراتژیک از شمال‌غرب تا تنگه هرمز و خراسان",
    difficultyTagFa: "ویژه",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      // Western / Northwestern highlands
      { id: 0, x: 155, y: 155, radius: 102, kind: "capital", initialOwner: "p1", initialTroops: 30 },
      { id: 1, x: 185, y: 315, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
      { id: 2, x: 245, y: 455, radius: 94, kind: "fortress", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 17 },
      // Northern Caspian & Alborz corridor
      { id: 3, x: 325, y: 145, radius: 94, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 4, x: 470, y: 160, radius: 98, kind: "capital", initialOwner: "neutral", initialTroops: 26 },
      { id: 5, x: 635, y: 155, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      // Central Plateau
      { id: 6, x: 350, y: 290, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 7, x: 505, y: 305, radius: 100, kind: "fortress", initialOwner: "neutral", initialTroops: 22 },
      { id: 8, x: 665, y: 295, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      // Southern Zagros, Fars & Persian Gulf Strait
      { id: 9, x: 410, y: 460, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 13 },
      { id: 10, x: 575, y: 475, radius: 98, kind: "fortress", initialOwner: "neutral", initialTroops: 20 },
      // Eastern Khorasan & Makran
      { id: 11, x: 810, y: 175, radius: 100, kind: "fortress", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 17 },
      { id: 12, x: 830, y: 340, radius: 102, kind: "capital", initialOwner: "p2", initialTroops: 30 },
      { id: 13, x: 745, y: 480, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
    ],
  },
  {
    id: "europe-theatre",
    nameFa: "جبهه اروپا",
    subtitleFa: "جزایر، شبه‌جزیره ایتالیا و قلب قاره سبز",
    difficultyTagFa: "واقع‌گرایانه",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      // Iberia & Western Europe
      { id: 0, x: 140, y: 450, radius: 98, kind: "capital", initialOwner: "p1", initialTroops: 30 },
      { id: 1, x: 225, y: 160, radius: 88, kind: "fortress", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 16 },
      { id: 2, x: 270, y: 335, radius: 98, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
      // Northern Sea & Scandinavia
      { id: 3, x: 435, y: 125, radius: 94, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 4, x: 615, y: 125, radius: 96, kind: "fortress", initialOwner: "neutral", initialTroops: 18 },
      // Central Europe & Alps
      { id: 5, x: 435, y: 275, radius: 100, kind: "capital", initialOwner: "neutral", initialTroops: 26 },
      { id: 6, x: 480, y: 465, radius: 92, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 7, x: 595, y: 295, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 16 },
      // Balkans & Mediterranean
      { id: 8, x: 650, y: 455, radius: 96, kind: "fortress", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 18 },
      // Eastern Front
      { id: 9, x: 770, y: 175, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 10, x: 765, y: 335, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 13 },
      { id: 11, x: 870, y: 245, radius: 100, kind: "capital", initialOwner: "p2", initialTroops: 30 },
      { id: 12, x: 830, y: 475, radius: 94, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
    ],
  },
  {
    id: "twin-archipelago",
    nameFa: "مجمع‌الجزایر دوگانه",
    subtitleFa: "نبرد متقارن دو سوی دریا بر سر دژ میانی",
    difficultyTagFa: "کلاسیک",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 140, y: 310, radius: 100, kind: "capital", initialOwner: "p1", initialTroops: 30 },
      { id: 1, x: 255, y: 155, radius: 94, kind: "standard", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 10 },
      { id: 2, x: 255, y: 465, radius: 94, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 3, x: 380, y: 245, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 4, x: 380, y: 375, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 5, x: 500, y: 120, radius: 88, kind: "fortress", initialOwner: "neutral", initialTroops: 22 },
      { id: 6, x: 500, y: 310, radius: 98, kind: "capital", initialOwner: "neutral", initialTroops: 28 },
      { id: 7, x: 500, y: 500, radius: 88, kind: "fortress", initialOwner: "neutral", initialTroops: 22 },
      { id: 8, x: 620, y: 245, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 9, x: 620, y: 375, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 10, x: 745, y: 155, radius: 94, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 11, x: 745, y: 465, radius: 94, kind: "standard", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 10 },
      { id: 12, x: 860, y: 310, radius: 100, kind: "capital", initialOwner: "p2", initialTroops: 30 },
    ],
  },
  {
    id: "imperial-citadel",
    nameFa: "دژ امپراتوری",
    subtitleFa: "حلقه‌ای از استان‌ها پیرامون پایتخت مرکزی",
    difficultyTagFa: "استراتژیک",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 500, y: 310, radius: 104, kind: "capital", initialOwner: "neutral", initialTroops: 34 },
      { id: 1, x: 155, y: 165, radius: 96, kind: "capital", initialOwner: "p1", initialTroops: 30 },
      { id: 2, x: 845, y: 455, radius: 96, kind: "capital", initialOwner: "p2", initialTroops: 30 },
      { id: 3, x: 845, y: 165, radius: 94, kind: "fortress", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 18 },
      { id: 4, x: 155, y: 455, radius: 94, kind: "fortress", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 18 },
      { id: 5, x: 335, y: 130, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 6, x: 665, y: 130, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 7, x: 335, y: 490, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 12 },
      { id: 8, x: 665, y: 490, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 9, x: 265, y: 310, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 10, x: 735, y: 310, radius: 90, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 11, x: 500, y: 120, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 16 },
      { id: 12, x: 500, y: 500, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 16 },
    ],
  },
  {
    id: "continental-clash",
    nameFa: "نبرد قاره‌ها",
    subtitleFa: "نقشه بزرگ ۱۸ استانی برای جنگ‌های حماسی و ۴ جانبه",
    difficultyTagFa: "حماسی",
    supportsFfa: true,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    territories: [
      { id: 0, x: 120, y: 140, radius: 90, kind: "capital", initialOwner: "p1", initialTroops: 32 },
      { id: 1, x: 120, y: 480, radius: 90, kind: "fortress", initialOwner: "neutral", ffaOwner: "p3", initialTroops: 16 },
      { id: 2, x: 880, y: 480, radius: 90, kind: "capital", initialOwner: "p2", initialTroops: 32 },
      { id: 3, x: 880, y: 140, radius: 90, kind: "fortress", initialOwner: "neutral", ffaOwner: "p4", initialTroops: 16 },
      { id: 4, x: 255, y: 115, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 5, x: 160, y: 310, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
      { id: 6, x: 255, y: 505, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 7, x: 340, y: 235, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 8, x: 340, y: 385, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 9, x: 500, y: 115, radius: 84, kind: "fortress", initialOwner: "neutral", initialTroops: 20 },
      { id: 10, x: 500, y: 245, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 18 },
      { id: 11, x: 500, y: 375, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 18 },
      { id: 12, x: 500, y: 505, radius: 84, kind: "fortress", initialOwner: "neutral", initialTroops: 20 },
      { id: 13, x: 660, y: 235, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 14, x: 660, y: 385, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 14 },
      { id: 15, x: 745, y: 115, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
      { id: 16, x: 840, y: 310, radius: 86, kind: "standard", initialOwner: "neutral", initialTroops: 11 },
      { id: 17, x: 745, y: 505, radius: 84, kind: "standard", initialOwner: "neutral", initialTroops: 9 },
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
      { id: 0, x: 185, y: 310, radius: 106, kind: "capital", initialOwner: "p1", initialTroops: 32 },
      { id: 1, x: 815, y: 310, radius: 106, kind: "capital", initialOwner: "p2", initialTroops: 32 },
      { id: 2, x: 345, y: 165, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 3, x: 345, y: 455, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 4, x: 500, y: 150, radius: 94, kind: "fortress", initialOwner: "neutral", initialTroops: 18 },
      { id: 5, x: 500, y: 310, radius: 98, kind: "capital", initialOwner: "neutral", initialTroops: 22 },
      { id: 6, x: 500, y: 470, radius: 94, kind: "fortress", initialOwner: "neutral", initialTroops: 18 },
      { id: 7, x: 655, y: 165, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
      { id: 8, x: 655, y: 455, radius: 96, kind: "standard", initialOwner: "neutral", initialTroops: 10 },
    ],
  },
];

export function getMapById(mapId: string): MapDefinition {
  return MAPS.find((m) => m.id === mapId) ?? MAPS[0];
}

/**
 * Clips a polygon against a half-plane defined by (p - origin) . normal <= 0.
 * Produces interlocking province borders without overlaps.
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
 * Generates a realistic multi-octave coastline seed polygon around (cx, cy)
 * so outer boundaries look like natural capes, bays, and peninsulas.
 */
function createRealisticCoastSeed(
  cx: number,
  cy: number,
  radius: number,
  seedId: number
): Point[] {
  const sides = 36;
  const points: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    const coastWave =
      1 +
      0.085 * Math.sin(angle * 3 + seedId * 1.9) +
      0.055 * Math.cos(angle * 5 - seedId * 2.7) +
      0.032 * Math.sin(angle * 7 + seedId * 4.1);
    const r = radius * coastWave;
    points.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  return points;
}

const geometryCache = new Map<string, TerritoryGeometry[]>();

/**
 * Computes and caches Voronoi-clipped realistic territory polygons for a map.
 */
export function getMapGeometry(mapId: string): TerritoryGeometry[] {
  const cached = geometryCache.get(mapId);
  if (cached) return cached;

  const map = getMapById(mapId);
  const borderGap = 3.2;
  const edgeMargin = 14;

  const geometries: TerritoryGeometry[] = map.territories.map((t) => {
    let poly = createRealisticCoastSeed(t.x, t.y, t.radius, t.id);

    // Clip against map bounding box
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

    // Clip against perpendicular bisectors with neighboring territories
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
  fallbackRadius = 62
): TerritoryGeometry | null {
  for (const geo of geometries) {
    if (isPointInPolygon(point, geo.polygon)) {
      return geo;
    }
  }
  // Touch-friendly fallback for finger taps near territory borders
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
