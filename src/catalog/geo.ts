/** Small geodesy helpers on a spherical Earth (mean radius). Accurate to about 0.5% — fine for on-map measuring. */
import type { BBox } from "./types";

export const EARTH_RADIUS_M = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance between two [lon, lat] points, in metres. */
export function distance(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Length of a [lon, lat] path, in metres. */
export function pathLength(points: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1]!, points[i]!);
  return total;
}

/** Area of a [lon, lat] ring on the sphere, in square metres (ring need not be closed). */
export function ringArea(points: [number, number][]): number {
  if (points.length < 3) return 0;
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const [lon1, lat1] = points[i]!;
    const [lon2, lat2] = points[(i + 1) % points.length]!;
    total += rad(lon2 - lon1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function formatDistance(metres: number, units: "metric" | "imperial" = "metric", locale?: string): string {
  if (units === "imperial") {
    const feet = metres * 3.28084;
    return feet < 5280 ? `${Math.round(feet).toLocaleString(locale)} ft` : `${(feet / 5280).toLocaleString(locale, { maximumFractionDigits: 2 })} mi`;
  }
  return metres < 1000 ? `${Math.round(metres).toLocaleString(locale)} m` : `${(metres / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} km`;
}

export function formatArea(sqm: number, units: "metric" | "imperial" = "metric", locale?: string): string {
  if (units === "imperial") {
    const acres = sqm / 4046.8564224;
    return acres < 640
      ? `${acres.toLocaleString(locale, { maximumFractionDigits: 1 })} acres`
      : `${(acres / 640).toLocaleString(locale, { maximumFractionDigits: 2 })} sq mi`;
  }
  return sqm < 1_000_000
    ? `${(sqm / 10_000).toLocaleString(locale, { maximumFractionDigits: 2 })} ha`
    : `${(sqm / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 2 })} km²`;
}

/** Bounding box of any GeoJSON geometry. */
export function geometryBBox(geometry: GeoJSON.Geometry): BBox | undefined {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity;
  const visit = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") {
      const [x, y] = c as number[];
      if (x! < w) w = x!;
      if (x! > e) e = x!;
      if (y! < s) s = y!;
      if (y! > n) n = y!;
    } else if (Array.isArray(c)) c.forEach(visit);
  };
  if (geometry.type === "GeometryCollection") geometry.geometries.forEach((g) => visit("coordinates" in g ? g.coordinates : []));
  else visit(geometry.coordinates);
  return Number.isFinite(w) ? [w, s, e, n] : undefined;
}

/**
 * The box around several [west, south, east, north] boxes. A box written across the antimeridian (its west is east of
 * its east) counts as the whole way round; boxes that aren't four finite numbers, or whose south is north of their
 * north, are left out. Undefined when nothing usable is given.
 */
export function unionBBox(boxes: readonly (BBox | undefined)[]): BBox | undefined {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity;
  for (const box of boxes) {
    if (!box || box.length < 4 || !box.every((v) => Number.isFinite(v)) || box[1] > box[3]) continue;
    const [west, east] = box[0] <= box[2] ? [box[0], box[2]] : [-180, 180];
    if (west < w) w = west;
    if (east > e) e = east;
    if (box[1] < s) s = box[1];
    if (box[3] > n) n = box[3];
  }
  return Number.isFinite(w) ? [w, s, e, n] : undefined;
}

/** Format a coordinate as decimal degrees with hemisphere letters, e.g. "47.0379° N, 122.9007° W". */
export function formatLngLat(lng: number, lat: number, digits = 4): string {
  return `${Math.abs(lat).toFixed(digits)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lng).toFixed(digits)}° ${lng >= 0 ? "E" : "W"}`;
}

/** Anything with MapLibre's fitBounds (kept structural so this module needs no map library). */
export interface FitsBounds {
  fitBounds: (bounds: [[number, number], [number, number]], options?: { padding?: number; maxZoom?: number; animate?: boolean }) => unknown;
}

/** Fit a map to a [west, south, east, north] box. Does nothing without a map or a box. `animate: false` goes there at once. */
export function zoomToBBox(
  map: FitsBounds | null | undefined,
  bbox: BBox | undefined,
  options: { padding?: number; maxZoom?: number; animate?: boolean } = {},
): void {
  if (!map || !bbox) return;
  map.fitBounds(
    [
      [bbox[0], bbox[1]],
      [bbox[2], bbox[3]],
    ],
    { padding: 32, maxZoom: 14, ...options },
  );
}
