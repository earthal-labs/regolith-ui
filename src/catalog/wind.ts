import type { FetchLike } from "./load";
import { colormapColors, type RasterRamp } from "./colormap";
import { frameLevels, MERCATOR_CODES, type RasterFrame } from "./rasterFrames";
import { decodeTiff } from "./tiffClient";
import type { PortolanAsset, PortolanItem } from "./types";

/** One band of one asset on each item: `{ asset, band }`, band 1-based. A plain string is an asset key, band 1. */
export interface WindBandRef {
  asset: string;
  band: number;
}

/** How a collection's items describe wind, from `regolith:wind`. */
export interface WindSpec {
  u: WindBandRef;
  v: WindBandRef;
  /** The band coloured under the particles (gust, say). Without it the field is wind speed from u and v. */
  color?: WindBandRef;
  /** Range for the speed field when there is no `color` band. */
  rescale?: [number, number];
  colormap?: string;
  /**
   * "field": a coloured field with white streaks over it. "streaks": streaks coloured by speed. "overlay": white
   * streaks alone, to lay over another layer (the `color` band is ignored and never fetched).
   */
  style: WindStyle;
}

export type WindStyle = "field" | "streaks" | "overlay";
const STYLES: readonly WindStyle[] = ["field", "streaks", "overlay"];

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function bandRef(v: unknown): WindBandRef | undefined {
  if (typeof v === "string" && v) return { asset: v, band: 1 };
  if (v && typeof v === "object") {
    const { asset, band } = v as Record<string, unknown>;
    if (typeof asset !== "string" || !asset) return undefined;
    const b = num(band) ?? 1;
    return Number.isInteger(b) && b >= 1 ? { asset, band: b } : undefined;
  }
  return undefined;
}

/** A collection's `regolith:wind`, or undefined when it has none or it lacks a usable `u` and `v`. */
export function windOf(collection: { raw: Record<string, unknown> } | undefined): WindSpec | undefined {
  const raw = collection?.raw["regolith:wind"];
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const u = bandRef(r.u);
  const v = bandRef(r.v);
  if (!u || !v) return undefined;
  const rescale = Array.isArray(r.rescale) && num(r.rescale[0]) !== undefined && num(r.rescale[1]) !== undefined ? (r.rescale as [number, number]) : undefined;
  const style = STYLES.includes(r.style as WindStyle) ? (r.style as WindStyle) : "field";
  return {
    u,
    v,
    color: style === "overlay" ? undefined : bandRef(r.color),
    rescale,
    colormap: typeof r.colormap === "string" && colormapColors(r.colormap) ? r.colormap : undefined,
    style,
  };
}

/** What a band's STAC metadata says about its values. */
export interface BandInfo {
  scale: number;
  offset: number;
  nodata?: number;
  unit?: string;
  min?: number;
  max?: number;
  colormap?: string;
}

interface RawBand {
  nodata?: number | string;
  scale?: number;
  offset?: number;
  unit?: string;
  statistics?: { minimum?: number; maximum?: number };
  "render:colormap_name"?: string;
  "render:rescale"?: unknown;
}

/** Band `n` (1-based) of an asset: per-band values first, then the asset's own (`render:rescale` indexed by band). */
export function bandInfo(asset: PortolanAsset, n: number): BandInfo {
  const raw = asset.raw as Record<string, unknown>;
  const list = raw.bands ?? raw["raster:bands"] ?? raw["eo:bands"];
  const band: RawBand = (Array.isArray(list) ? (list[n - 1] as RawBand | undefined) : undefined) ?? {};
  const pair = (v: unknown): [number, number] | undefined =>
    Array.isArray(v) && num(v[0]) !== undefined && num(v[1]) !== undefined ? [v[0] as number, v[1] as number] : undefined;
  const bandRescale = pair(band["render:rescale"]) ?? (Array.isArray(band["render:rescale"]) ? pair(band["render:rescale"][0]) : undefined);
  const assetRescale = Array.isArray(raw["render:rescale"]) ? pair((raw["render:rescale"] as unknown[])[n - 1]) : undefined;
  const range = bandRescale ?? assetRescale;
  const name = band["render:colormap_name"] ?? raw["render:colormap_name"];
  return {
    scale: num(band.scale) ?? 1,
    offset: num(band.offset) ?? 0,
    nodata: band.nodata === "nan" ? undefined : num(band.nodata ?? raw.nodata),
    unit: typeof band.unit === "string" ? band.unit : undefined,
    min: range?.[0] ?? num(band.statistics?.minimum),
    max: range?.[1] ?? num(band.statistics?.maximum),
    colormap: typeof name === "string" && colormapColors(name) ? name : undefined,
  };
}

/** Metres per second in one unit of wind speed. Unknown units are taken as m/s. */
export function toMetresPerSecond(unit: string | undefined): number {
  const u = (unit ?? "").toLowerCase().replace(/\s+/g, "");
  if (/^(kt|kts|knot|knots|kn)$/.test(u)) return 0.514444;
  if (/^(mph|mi\/h|mih-1)$/.test(u)) return 0.44704;
  if (/^(km\/h|kmh|kph|kmh-1)$/.test(u)) return 1 / 3.6;
  return 1;
}

const assetOf = (item: PortolanItem, key: string) => item.assets.find((a) => a.key === key);

/** Whether every step has the assets the spec names. */
export function windDrawable(spec: WindSpec, steps: PortolanItem[]): boolean {
  const keys = [spec.u, spec.v, spec.color].filter((r): r is WindBandRef => !!r).map((r) => r.asset);
  return steps.length > 0 && steps.every((item) => keys.every((k) => assetOf(item, k)));
}

/**
 * The colour ramp of the field under the particles, over every step: the `color` band's own range and colours, or
 * wind speed from 0 to `rescale` (else the largest u or v value, else 30) in u's unit. Turbo by default.
 */
export function windRamp(spec: WindSpec, steps: PortolanItem[]): RasterRamp | undefined {
  if (steps.length === 0) return undefined;
  const infos = steps.map((item) => {
    if (spec.color) {
      const a = assetOf(item, spec.color.asset);
      return a ? bandInfo(a, spec.color.band) : undefined;
    }
    const u = assetOf(item, spec.u.asset);
    const v = assetOf(item, spec.v.asset);
    if (!u || !v) return undefined;
    const ui = bandInfo(u, spec.u.band);
    const vi = bandInfo(v, spec.v.band);
    const ends = [ui.min, ui.max, vi.min, vi.max].filter((x): x is number => x !== undefined).map(Math.abs);
    return { ...ui, min: 0, max: ends.length ? Math.max(...ends) : undefined, colormap: undefined };
  });
  const known = infos.filter((i): i is BandInfo => !!i);
  if (known.length === 0) return undefined;
  const mins = known.map((i) => i.min).filter((x): x is number => x !== undefined);
  const maxs = known.map((i) => i.max).filter((x): x is number => x !== undefined);
  const min = spec.rescale?.[0] ?? (mins.length ? Math.min(...mins) : 0);
  let max = spec.rescale?.[1] ?? (maxs.length ? Math.max(...maxs) : 30);
  if (max <= min) max = min + 1;
  return { colormap: spec.colormap ?? known[0]!.colormap ?? "turbo", min, max, unit: known[0]!.unit };
}

/** One wind component on a grid, as stored (scale and offset still to apply). */
export interface WindComponent {
  values: ArrayLike<number>;
  scale: number;
  offset: number;
  nodata?: number;
}

/** A decoded step: u and v on one Web Mercator grid, speeds converted to m/s on read. */
export interface WindGrid {
  width: number;
  height: number;
  /** [west, south, east, north] in Web Mercator metres. */
  bounds: [number, number, number, number];
  u: WindComponent;
  v: WindComponent;
  /** Multiplies u and v into m/s. */
  toMps: number;
}

/** u and v (m/s) at a pixel index, or undefined for nodata. */
export function windAt(grid: WindGrid, i: number): [number, number] | undefined {
  const ru = grid.u.values[i]!;
  const rv = grid.v.values[i]!;
  if (Number.isNaN(ru) || Number.isNaN(rv) || ru === grid.u.nodata || rv === grid.v.nodata) return undefined;
  return [(ru * grid.u.scale + grid.u.offset) * grid.toMps, (rv * grid.v.scale + grid.v.offset) * grid.toMps];
}

const HALF = 20037508.342789244;

/**
 * A raster frame's colour position (0-1) at a point in 0-1 Mercator coordinates, nearest pixel, or NaN outside it or on
 * nodata. Wind streaks use it to take the colour of another layer (temperature, say) where they are.
 */
export function sampleLevel(frame: RasterFrame, mx: number, my: number): number {
  const [w, s, e, n] = frame.bounds;
  const x = Math.floor(((mx * 2 * HALF - HALF - w) / (e - w)) * frame.width);
  const y = Math.floor(((n - (HALF - my * 2 * HALF)) / (n - s)) * frame.height);
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return NaN;
  const i = (y * frame.width + x) * 2;
  return frame.data[i + 1]! < 128 ? NaN : frame.data[i]! / 255;
}

/**
 * `sampleWind` without allocating: writes u and v (m/s) into `out` and returns true, or false outside the grid or next
 * to nodata. The particle loop calls this thousands of times a frame, so it makes no arrays.
 */
export function sampleWindInto(grid: WindGrid, mx: number, my: number, out: [number, number]): boolean {
  const [w, s, e, n] = grid.bounds;
  const fx = ((mx * 2 * HALF - HALF - w) / (e - w)) * grid.width - 0.5;
  const fy = ((n - (HALF - my * 2 * HALF)) / (n - s)) * grid.height - 0.5;
  const W = grid.width;
  const H = grid.height;
  if (fx < -0.5 || fy < -0.5 || fx > W - 0.5 || fy > H - 0.5) return false;
  const x0 = Math.max(0, Math.min(W - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(H - 1, Math.floor(fy)));
  const x1 = Math.min(W - 1, x0 + 1);
  const y1 = Math.min(H - 1, y0 + 1);
  const tx = Math.max(0, Math.min(1, fx - x0));
  const ty = Math.max(0, Math.min(1, fy - y0));
  const { u, v } = grid;
  const uv = u.values;
  const vv = v.values;
  const i00 = y0 * W + x0;
  const i01 = y0 * W + x1;
  const i10 = y1 * W + x0;
  const i11 = y1 * W + x1;
  const a = uv[i00]!,
    b = uv[i01]!,
    c = uv[i10]!,
    d = uv[i11]!;
  const p = vv[i00]!,
    q = vv[i01]!,
    r = vv[i10]!,
    t = vv[i11]!;
  // NaN or nodata anywhere in the four corners: nothing to follow here.
  if (a !== a || b !== b || c !== c || d !== d || p !== p || q !== q || r !== r || t !== t) return false;
  const un = u.nodata;
  const vn = v.nodata;
  if (un !== undefined && (a === un || b === un || c === un || d === un)) return false;
  if (vn !== undefined && (p === vn || q === vn || r === vn || t === vn)) return false;
  const ru = a + (b - a) * tx + (c + (d - c) * tx - (a + (b - a) * tx)) * ty;
  const rv = p + (q - p) * tx + (r + (t - r) * tx - (p + (q - p) * tx)) * ty;
  out[0] = (ru * u.scale + u.offset) * grid.toMps;
  out[1] = (rv * v.scale + v.offset) * grid.toMps;
  return true;
}

/**
 * Wind (m/s, east and north) at a point in MapLibre's 0-1 Mercator coordinates, bilinearly interpolated, or undefined
 * outside the grid or next to nodata.
 */
export function sampleWind(grid: WindGrid, mx: number, my: number): [number, number] | undefined {
  const [w, s, e, n] = grid.bounds;
  const x = mx * 2 * HALF - HALF;
  const y = HALF - my * 2 * HALF;
  const fx = ((x - w) / (e - w)) * grid.width - 0.5;
  const fy = ((n - y) / (n - s)) * grid.height - 0.5;
  if (fx < -0.5 || fy < -0.5 || fx > grid.width - 0.5 || fy > grid.height - 0.5) return undefined;
  const x0 = Math.max(0, Math.min(grid.width - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(grid.height - 1, Math.floor(fy)));
  const x1 = Math.min(grid.width - 1, x0 + 1);
  const y1 = Math.min(grid.height - 1, y0 + 1);
  const tx = Math.max(0, Math.min(1, fx - x0));
  const ty = Math.max(0, Math.min(1, fy - y0));
  const a = windAt(grid, y0 * grid.width + x0);
  const b = windAt(grid, y0 * grid.width + x1);
  const c = windAt(grid, y1 * grid.width + x0);
  const d = windAt(grid, y1 * grid.width + x1);
  if (!a || !b || !c || !d) return undefined;
  const lerp = (p: number, q: number, t: number) => p + (q - p) * t;
  return [lerp(lerp(a[0], b[0], tx), lerp(c[0], d[0], tx), ty), lerp(lerp(a[1], b[1], tx), lerp(c[1], d[1], tx), ty)];
}

/** A decoded step: the grid the particles follow, and the coloured field under them (only for "field"). */
export interface WindFrame {
  grid: WindGrid;
  field?: RasterFrame;
  /** Another layer's frame at the same time, to colour the streaks by (Symbology: streaks by layer). */
  tint?: RasterFrame;
}

/**
 * Pixels across that the streaks need. Particles follow the wind smoothly at any grid size, so finer grids (a
 * 2 km national grid) only cost decoding time and memory: they are read from the file's smallest overview at least this wide.
 */
export const WIND_MAX_WIDTH = 1024;

/**
 * Fetch one step's u, v (and colour) bands and decode them. Each asset is fetched once however many bands it holds,
 * so one multi-band COG per step is one request. Every band must be on the same Web Mercator grid.
 */
export async function decodeWindFrame(
  item: PortolanItem,
  spec: WindSpec,
  ramp: RasterRamp,
  fetchFn: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<WindFrame> {
  const refs = [spec.u, spec.v, ...(spec.color && spec.style === "field" ? [spec.color] : [])];
  const wanted = new Map<string, Set<number>>();
  for (const r of refs) wanted.set(r.asset, (wanted.get(r.asset) ?? new Set()).add(r.band));
  let shape: { width: number; height: number; bounds: [number, number, number, number] } | undefined;
  const bands = new Map<string, ArrayLike<number>>();
  await Promise.all(
    [...wanted].map(async ([key, numbers]) => {
      const asset = assetOf(item, key);
      if (!asset) throw new Error(`item ${item.id} has no "${key}" asset`);
      const response = await fetchFn(asset.href, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${asset.href}`);
      const buffer = await response.arrayBuffer();
      signal?.throwIfAborted();
      const list = [...numbers].sort((a, b) => a - b);
      const tiff = await decodeTiff(buffer, { samples: list.map((b) => b - 1), minWidth: WIND_MAX_WIDTH }).catch((err: Error) => {
        throw new Error(`${asset.href}: ${err.message}`);
      });
      if (!tiff.projected || !MERCATOR_CODES.has(tiff.epsg)) throw new Error(`${asset.href} is not in Web Mercator (EPSG:3857)`);
      const here = { width: tiff.width, height: tiff.height, bounds: tiff.bounds };
      if (shape && (shape.width !== here.width || shape.height !== here.height)) throw new Error("the wind bands are on different grids");
      shape ??= here;
      list.forEach((b, k) => bands.set(`${key}#${b}`, tiff.bands![k]!));
      // The file's own nodata, for bands whose metadata doesn't say.
      bands.set(`${key}#nodata`, [tiff.nodata ?? NaN]);
    }),
  );
  const component = (r: WindBandRef): WindComponent => {
    const info = bandInfo(assetOf(item, r.asset)!, r.band);
    const fileNodata = bands.get(`${r.asset}#nodata`)![0]!;
    return {
      values: bands.get(`${r.asset}#${r.band}`)!,
      scale: info.scale,
      offset: info.offset,
      nodata: info.nodata ?? (Number.isNaN(fileNodata) ? undefined : fileNodata),
    };
  };
  const uInfo = bandInfo(assetOf(item, spec.u.asset)!, spec.u.band);
  const grid: WindGrid = { ...shape!, u: component(spec.u), v: component(spec.v), toMps: toMetresPerSecond(uInfo.unit) };
  if (spec.style !== "field") return { grid };

  let data: Uint8Array;
  if (spec.color) {
    const c = component(spec.color);
    data = frameLevels(c.values, { ...ramp, scale: c.scale, offset: c.offset, nodata: c.nodata });
  } else {
    // Speed in u's own unit, so it matches the ramp and the legend.
    const speed = new Float32Array(grid.width * grid.height);
    for (let i = 0; i < speed.length; i++) {
      const uv = windAt(grid, i);
      speed[i] = uv ? Math.hypot(uv[0], uv[1]) / grid.toMps : NaN;
    }
    data = frameLevels(speed, { ...ramp, scale: 1, offset: 0, nodata: undefined });
  }
  return { grid, field: { width: grid.width, height: grid.height, bounds: grid.bounds, data } };
}
