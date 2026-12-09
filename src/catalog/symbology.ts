import type { ExpressionSpecification, LayerSpecification } from "maplibre-gl";
import { colormapColors, COLORMAPS, rampTable, type RasterRamp } from "./colormap";

/**
 * How a layer is symbolized, chosen in the Symbology panel or published as a collection's `regolith:symbology`.
 *
 * - `single`: one colour for everything (vector).
 * - `unique`: a colour per category of a field (vector).
 * - `classified`: class breaks over a numeric field or a raster's values, one colour per class.
 * - `continuous`: a smooth ramp over a numeric field, from `min` to `max` (vector).
 * - `stretch`: a raster's values stretched over a ramp from `min` to `max` (min-max, percent clip, standard deviations
 *   or custom).
 *
 * Every number the map needs (`min`, `max`, `breaks`, `categories`) is stored resolved, so a saved symbology draws the
 * same on any machine without reading the data first. `method`, `stretch`, `percent` and `stddevs` say how they were
 * found, for the panel.
 */
export interface Symbology {
  type: SymbologyType;
  /** Vector attribute the colour follows. Not used for rasters. */
  field?: string;
  /** `single`: the colour. */
  color?: string;
  /** Ramp name from COLORMAPS (STAC `render:colormap_name` names). */
  colormap?: string;
  /** Run the ramp the other way. */
  reverse?: boolean;
  /** `continuous` and `stretch`: the values at the ends of the ramp. */
  min?: number;
  max?: number;
  /** `stretch`: how min and max were chosen. */
  stretch?: StretchMethod;
  /** Percent clipped at each end for the "percent" stretch. Default 2. */
  percent?: number;
  /** Standard deviations each side of the mean for the "stddev" stretch. Default 2. */
  stddevs?: number;
  /** `classified`: how the breaks were found. */
  method?: ClassMethod;
  /** `classified`: where each class after the first starts, ascending (classes = breaks + 1). */
  breaks?: number[];
  /** `classified`: one colour per class. Default sampled from `colormap`. */
  colors?: string[];
  /** `unique`: a colour per value. */
  categories?: SymbologyCategory[];
  /** `unique`: the colour of every other value. Default a light grey. */
  other?: string;
  /** Point radius or line width in CSS pixels. Default the style's own. */
  size?: number;
  /** Wind layers: how the streaks are coloured, and whether the coloured field under them shows. */
  wind?: WindSymbology;
}

export type SymbologyType = "single" | "unique" | "classified" | "continuous" | "stretch";
export type ClassMethod = "equal" | "quantile" | "jenks" | "stddev" | "manual";
export type StretchMethod = "minmax" | "percent" | "stddev" | "custom";

export interface SymbologyCategory {
  value: string;
  color: string;
  /** Shown in the legend instead of the value. */
  label?: string;
}

export interface WindSymbology {
  /** "white" streaks, streaks coloured by "speed", or by another "layer"'s value where each streak is. */
  streaks: "white" | "speed" | "layer";
  /** Collection id of the layer to colour streaks by (an animated single-band raster on the same times). */
  layer?: string;
  /** Show the coloured field under the streaks (only for wind collections drawn with a field). Default true. */
  field?: boolean;
}

export const SYMBOLOGY_TYPES: readonly SymbologyType[] = ["single", "unique", "classified", "continuous", "stretch"];
export const CLASS_METHODS: readonly ClassMethod[] = ["equal", "quantile", "jenks", "stddev", "manual"];
export const STRETCH_METHODS: readonly StretchMethod[] = ["minmax", "percent", "stddev", "custom"];
export const NO_DATA_COLOR = "#d9dde3";
export const OTHER_COLOR = "#c3c8d0";
/** Most categories `unique` lists before the rest share the "other" colour. */
export const MAX_CATEGORIES = 24;
export const MIN_CLASSES = 2;
export const MAX_CLASSES = 10;

/** Ramps offered in the panel, in the order shown: sequential first, then diverging, then rainbow-like. */
export const PANEL_RAMPS = [
  "viridis",
  "blues",
  "greens",
  "reds",
  "ylorrd",
  "ylgnbu",
  "magma",
  "inferno",
  "rdylbu_r",
  "rdbu_r",
  "spectral_r",
  "coolwarm",
  "turbo",
  "greys",
];

/** Distinct colours for categories (ColorBrewer Set2, Dark2 and Set3, readable on light basemaps): 26 before any repeats. */
export const CATEGORY_COLORS = [
  "#66c2a5",
  "#fc8d62",
  "#8da0cb",
  "#e78ac3",
  "#a6d854",
  "#ffd92f",
  "#e5c494",
  "#1b9e77",
  "#d95f02",
  "#7570b3",
  "#e7298a",
  "#66a61e",
  "#e6ab02",
  "#a6761d",
  "#8dd3c7",
  "#bebada",
  "#fb8072",
  "#80b1d3",
  "#fdb462",
  "#b3de69",
  "#fccde5",
  "#bc80bd",
  "#ccebc5",
  "#ffed6f",
  "#d9d9d9",
  "#666666",
];

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** The ramp name with `_r` toggled by `reverse`, so `colormapColors` returns it the right way round. */
export function rampName(colormap: string | undefined, reverse?: boolean, fallback = "viridis"): string {
  const name = colormap && colormapColors(colormap) ? colormap.toLowerCase() : fallback;
  if (!reverse) return name;
  return name.endsWith("_r") ? name.slice(0, -2) : `${name}_r`;
}

const hex2 = (n: number) => n.toString(16).padStart(2, "0");

/** `n` colours spread evenly along a ramp, ends included. */
export function rampColors(colormap: string | undefined, n: number, reverse?: boolean): string[] {
  const table = rampTable(colormapColors(rampName(colormap, reverse)) ?? COLORMAPS.viridis!);
  return Array.from({ length: n }, (_, i) => {
    const j = n === 1 ? 128 : Math.round((i / (n - 1)) * 255);
    return `#${hex2(table[j * 3]!)}${hex2(table[j * 3 + 1]!)}${hex2(table[j * 3 + 2]!)}`;
  });
}

/** A CSS gradient of a ramp, for swatches. */
export function rampGradient(colormap: string | undefined, reverse?: boolean): string {
  const colors = rampColors(colormap, 7, reverse);
  return `linear-gradient(to right, ${colors.map((c, i) => `${c} ${Math.round((i / 6) * 100)}%`).join(", ")})`;
}

/** Summary of numeric values: the sorted finite values (a sample for big inputs) and their moments. */
export interface ValueStats {
  count: number;
  min: number;
  max: number;
  mean: number;
  std: number;
  /** Ascending. At most `SAMPLE` values, spread evenly over the full sorted list. */
  sorted: number[];
}

export const SAMPLE = 4000;

/** Stats over the finite numbers in `values` (strings that parse as numbers count), or undefined if there are none. */
export function valueStats(values: Iterable<unknown>): ValueStats | undefined {
  const all: number[] = [];
  for (const v of values) {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : typeof v === "bigint" ? Number(v) : NaN;
    if (Number.isFinite(n)) all.push(n);
  }
  if (all.length === 0) return undefined;
  all.sort((a, b) => a - b);
  let sum = 0;
  for (const v of all) sum += v;
  const mean = sum / all.length;
  let sq = 0;
  for (const v of all) sq += (v - mean) ** 2;
  const sorted = all.length <= SAMPLE ? all : Array.from({ length: SAMPLE }, (_, i) => all[Math.round((i / (SAMPLE - 1)) * (all.length - 1))]!);
  return { count: all.length, min: all[0]!, max: all[all.length - 1]!, mean, std: Math.sqrt(sq / all.length), sorted };
}

/** The value below which `p` (0-1) of the sorted values fall, interpolated. */
export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const x = Math.max(0, Math.min(1, p)) * (sorted.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  return i + 1 < sorted.length ? sorted[i]! + (sorted[i + 1]! - sorted[i]!) * f : sorted[i]!;
}

/** A number rounded to `digits` significant figures, so breaks read cleanly ("12.3", not "12.34567"). */
export function roundTo(value: number, digits = 3): number {
  if (value === 0 || !Number.isFinite(value)) return value;
  return +value.toPrecision(digits);
}

/**
 * Fisher-Jenks natural breaks: the class starts that minimise the spread inside classes. O(k n²), so pass a sample
 * (`valueStats` keeps at most SAMPLE values; this thins further to 600).
 */
export function jenksBreaks(sorted: number[], classes: number): number[] {
  const data = sorted.length <= 600 ? sorted : Array.from({ length: 600 }, (_, i) => sorted[Math.round((i / 599) * (sorted.length - 1))]!);
  const n = data.length;
  const k = Math.min(classes, n);
  if (k < 2) return [];
  // lower[i][j]: first index of the last class when the first i values form j classes; cost[i][j]: its variance.
  const lower = Array.from({ length: n + 1 }, () => new Int32Array(k + 1));
  const cost = Array.from({ length: n + 1 }, () => new Float64Array(k + 1).fill(Infinity));
  for (let j = 1; j <= k; j++) {
    lower[1]![j] = 1;
    cost[1]![j] = 0;
  }
  for (let l = 2; l <= n; l++) {
    let s1 = 0;
    let s2 = 0;
    let w = 0;
    let v = 0;
    for (let m = 1; m <= l; m++) {
      const i3 = l - m + 1;
      const val = data[i3 - 1]!;
      s2 += val * val;
      s1 += val;
      w++;
      v = s2 - (s1 * s1) / w;
      const i4 = i3 - 1;
      if (i4 !== 0) {
        for (let j = 2; j <= k; j++) {
          if (cost[l]![j]! >= v + cost[i4]![j - 1]!) {
            lower[l]![j] = i3;
            cost[l]![j] = v + cost[i4]![j - 1]!;
          }
        }
      }
    }
    lower[l]![1] = 1;
    cost[l]![1] = v;
  }
  const breaks: number[] = [];
  let end = n;
  for (let j = k; j >= 2; j--) {
    const start = lower[end]![j]! - 1;
    breaks.unshift(data[start]!);
    end = start;
  }
  return breaks;
}

/** Interior class breaks (classes - 1 values, ascending, no repeats) for a method. "manual" keeps `current`. */
export function classBreaks(stats: ValueStats, method: ClassMethod, classes: number, current: number[] = []): number[] {
  const k = Math.max(MIN_CLASSES, Math.min(MAX_CLASSES, Math.round(classes)));
  let raw: number[];
  switch (method) {
    case "equal":
      raw = Array.from({ length: k - 1 }, (_, i) => stats.min + ((stats.max - stats.min) * (i + 1)) / k);
      break;
    case "quantile":
      raw = Array.from({ length: k - 1 }, (_, i) => quantile(stats.sorted, (i + 1) / k));
      break;
    case "jenks":
      raw = jenksBreaks(stats.sorted, k);
      break;
    case "stddev":
      // Classes one standard deviation wide, centred on the mean.
      raw = Array.from({ length: k - 1 }, (_, i) => stats.mean + stats.std * (i + 1 - k / 2));
      break;
    case "manual":
      raw = current.length ? current : classBreaks(stats, "equal", k);
      break;
  }
  const out: number[] = [];
  for (const b of raw.map((v) => roundTo(v, 4))) if (Number.isFinite(b) && (out.length === 0 || b > out[out.length - 1]!)) out.push(b);
  return out;
}

/** The ends of a stretch. "custom" keeps `current` (else min-max). */
export function stretchRange(stats: ValueStats, method: StretchMethod, options: { percent?: number; stddevs?: number; current?: [number, number] } = {}) {
  let lo: number;
  let hi: number;
  switch (method) {
    case "percent": {
      const p = Math.max(0, Math.min(49, options.percent ?? 2)) / 100;
      lo = quantile(stats.sorted, p);
      hi = quantile(stats.sorted, 1 - p);
      break;
    }
    case "stddev": {
      const n = options.stddevs ?? 2;
      lo = Math.max(stats.min, stats.mean - n * stats.std);
      hi = Math.min(stats.max, stats.mean + n * stats.std);
      break;
    }
    case "custom":
      [lo, hi] = options.current ?? [stats.min, stats.max];
      break;
    default:
      lo = stats.min;
      hi = stats.max;
  }
  if (!(hi > lo)) hi = lo + 1;
  return [roundTo(lo, 4), roundTo(hi, 4)] as [number, number];
}

/** One colour per class: the explicit `colors` when they fit, else sampled from the ramp. */
export function classColors(sym: Pick<Symbology, "colors" | "colormap" | "reverse">, classes: number): string[] {
  if (sym.colors && sym.colors.length === classes && sym.colors.every(isHex)) return sym.colors;
  return rampColors(sym.colormap, classes, sym.reverse);
}

/** The most common values of a field, most frequent first, as categories with colours. */
export function uniqueCategories(values: Iterable<unknown>, max = MAX_CATEGORIES): SymbologyCategory[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (v === null || v === undefined || v === "") continue;
    const key = String(v);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { numeric: true }))
    .slice(0, max)
    .map(([value], i) => ({ value, color: CATEGORY_COLORS[i % CATEGORY_COLORS.length]! }));
}

/** Read a symbology from catalog JSON (`regolith:symbology`) or a pasted copy, dropping anything that doesn't fit. */
export function parseSymbology(raw: unknown): Symbology | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (!SYMBOLOGY_TYPES.includes(r.type as SymbologyType)) return undefined;
  const out: Symbology = { type: r.type as SymbologyType };
  if (typeof r.field === "string" && r.field) out.field = r.field;
  if (isHex(r.color)) out.color = r.color;
  if (typeof r.colormap === "string" && colormapColors(r.colormap)) out.colormap = r.colormap.toLowerCase();
  if (r.reverse === true) out.reverse = true;
  const min = num(r.min);
  const max = num(r.max);
  if (min !== undefined && max !== undefined && max > min) Object.assign(out, { min, max });
  if (STRETCH_METHODS.includes(r.stretch as StretchMethod)) out.stretch = r.stretch as StretchMethod;
  if (num(r.percent) !== undefined) out.percent = r.percent as number;
  if (num(r.stddevs) !== undefined) out.stddevs = r.stddevs as number;
  if (CLASS_METHODS.includes(r.method as ClassMethod)) out.method = r.method as ClassMethod;
  if (Array.isArray(r.breaks)) {
    const b = r.breaks.filter((x): x is number => num(x) !== undefined);
    if (b.length === r.breaks.length && b.every((x, i) => i === 0 || x > b[i - 1]!)) out.breaks = b;
  }
  if (Array.isArray(r.colors) && r.colors.every(isHex)) out.colors = r.colors as string[];
  if (Array.isArray(r.categories)) {
    out.categories = r.categories
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
      .filter((c) => (typeof c.value === "string" || typeof c.value === "number") && isHex(c.color))
      .map((c) => ({ value: String(c.value), color: c.color as string, ...(typeof c.label === "string" && c.label ? { label: c.label } : {}) }));
  }
  if (isHex(r.other)) out.other = r.other;
  if (num(r.size) !== undefined && (r.size as number) > 0 && (r.size as number) <= 40) out.size = r.size as number;
  if (r.wind && typeof r.wind === "object") {
    const w = r.wind as Record<string, unknown>;
    if (w.streaks === "white" || w.streaks === "speed" || w.streaks === "layer") {
      out.wind = {
        streaks: w.streaks,
        ...(typeof w.layer === "string" && w.layer ? { layer: w.layer } : {}),
        ...(w.field === false ? { field: false } : {}),
      };
    }
  }
  return out;
}

/** A collection's published default, `regolith:symbology`, if it has a usable one. */
export function symbologyOf(collection: { raw: Record<string, unknown> } | undefined): Symbology | undefined {
  return parseSymbology(collection?.raw["regolith:symbology"]);
}

/** A symbology without the fields its type doesn't use, for saving or copying. */
export function cleanSymbology(sym: Symbology): Symbology {
  const keep: Record<SymbologyType, (keyof Symbology)[]> = {
    single: ["color", "size"],
    unique: ["field", "categories", "other", "size"],
    classified: ["field", "colormap", "reverse", "method", "breaks", "colors", "size"],
    continuous: ["field", "colormap", "reverse", "min", "max", "size"],
    stretch: ["colormap", "reverse", "stretch", "percent", "stddevs", "min", "max"],
  };
  const out: Record<string, unknown> = { type: sym.type };
  for (const k of keep[sym.type]) if (sym[k] !== undefined) out[k] = sym[k];
  if (sym.type === "stretch" && sym.stretch !== "percent") delete out.percent;
  if (sym.type === "stretch" && sym.stretch !== "stddev") delete out.stddevs;
  if (sym.wind) out.wind = sym.wind;
  return out as unknown as Symbology;
}

// ---------------------------------------------------------------------------------------------------------------------
// Vectors

const SENTINEL = -1.5e308;

/**
 * Whether a feature has a number to colour by. Tiles store numbers as numbers, but a CSV-born column may hold numeric
 * strings, so those count; null, missing, empty and non-numeric strings are no data (MapLibre's to-number would turn
 * null and "" into 0, a real-looking value).
 */
function hasNumber(value: ExpressionSpecification): ExpressionSpecification {
  return [
    "any",
    ["==", ["typeof", value], "number"],
    ["all", ["==", ["typeof", value], "string"], ["!=", value, ""], ["!=", ["to-number", value, SENTINEL], SENTINEL]],
  ] as unknown as ExpressionSpecification;
}

/**
 * The MapLibre colour for a vector symbology over `value` (how to read the field: `["get", f]` from the tiles or
 * `["feature-state", f]` for a joined column). Missing values get NO_DATA_COLOR. Undefined if it can't be drawn yet
 * (a `classified` with no breaks, say).
 */
export function vectorColor(sym: Symbology, value: ExpressionSpecification): ExpressionSpecification | string | undefined {
  if (sym.type === "single") return sym.color ?? "#3b6fb6";
  if (sym.type === "unique") {
    const cats = sym.categories ?? [];
    if (cats.length === 0) return sym.other ?? OTHER_COLOR;
    return ["match", ["to-string", value], ...cats.flatMap((c) => [c.value, c.color]), sym.other ?? OTHER_COLOR] as unknown as ExpressionSpecification;
  }
  const n: ExpressionSpecification = ["to-number", value];
  let ramp: ExpressionSpecification;
  if (sym.type === "classified") {
    const breaks = sym.breaks ?? [];
    if (breaks.length === 0) return undefined;
    const colors = classColors(sym, breaks.length + 1);
    ramp = ["step", n, colors[0]!, ...breaks.flatMap((b, i) => [b, colors[i + 1]!])] as unknown as ExpressionSpecification;
  } else {
    if (sym.min === undefined || sym.max === undefined) return undefined;
    const colors = rampColors(sym.colormap, 5, sym.reverse);
    const stops = colors.flatMap((c, i) => [roundTo(sym.min! + ((sym.max! - sym.min!) * i) / 4, 4), c]);
    ramp = ["interpolate", ["linear"], n, ...stops] as unknown as ExpressionSpecification;
  }
  return ["case", hasNumber(value), ramp, NO_DATA_COLOR] as unknown as ExpressionSpecification;
}

const COLOR_PROP: Partial<Record<LayerSpecification["type"], string>> = {
  fill: "fill-color",
  "fill-extrusion": "fill-extrusion-color",
  line: "line-color",
  circle: "circle-color",
};

const sourceLayerOf = (l: LayerSpecification) => (l as { "source-layer"?: string })["source-layer"] ?? "";
const sourceOf = (l: LayerSpecification) => (l as { source?: string }).source ?? "";

/**
 * The paint changes a symbology makes to each layer of a set, by layer id. Fills (and extrusions) and points take the
 * colour; a line takes it only when no fill on the same tile layer does (otherwise it is that fill's outline and keeps
 * its own colour). `size` sets line widths and point radii.
 */
export function symbologyPaint(
  layers: LayerSpecification[],
  sym: Symbology,
  valueOf: (field: string) => ExpressionSpecification,
): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  const color =
    sym.type === "single"
      ? vectorColor(sym, ["literal", null] as unknown as ExpressionSpecification)
      : sym.field
        ? vectorColor(sym, valueOf(sym.field))
        : undefined;
  if (color === undefined) return out;
  const filled = new Set(layers.filter((l) => l.type === "fill" || l.type === "fill-extrusion").map((l) => `${sourceOf(l)}|${sourceLayerOf(l)}`));
  for (const layer of layers) {
    const prop = COLOR_PROP[layer.type];
    if (!prop) continue;
    const paint: Record<string, unknown> = {};
    const outline = layer.type === "line" && filled.has(`${sourceOf(layer)}|${sourceLayerOf(layer)}`);
    if (!outline) paint[prop] = color;
    if (sym.size !== undefined && layer.type === "circle") paint["circle-radius"] = sym.size;
    if (sym.size !== undefined && layer.type === "line" && !outline) paint["line-width"] = sym.size;
    if (Object.keys(paint).length) out.set(layer.id, paint);
  }
  return out;
}

/** Layers with a symbology's paint applied, for the legend. */
export function symbolizeLayers(
  layers: LayerSpecification[],
  sym: Symbology | undefined,
  valueOf: (field: string) => ExpressionSpecification,
): LayerSpecification[] {
  if (!sym) return layers;
  const paint = symbologyPaint(layers, sym, valueOf);
  return layers.map((l) => {
    const p = paint.get(l.id);
    return p ? ({ ...l, paint: { ...((l.paint as object | undefined) ?? {}), ...p } } as LayerSpecification) : l;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Rasters

/**
 * The ramp a raster is drawn with under a symbology: the catalog's ramp (`base`, which also fixes nodata, scale and
 * offset) with the symbology's colours, range and class breaks. Without a symbology, `base` itself.
 */
export function rasterSymbologyRamp(base: RasterRamp, sym: Symbology | undefined): RasterRamp {
  if (!sym || (sym.type !== "stretch" && sym.type !== "classified" && sym.type !== "continuous")) return base;
  const colormap = rampName(sym.colormap ?? base.colormap, sym.reverse, base.colormap);
  if (sym.type === "classified" && sym.breaks?.length) {
    const colors = classColors({ ...sym, colormap: sym.colormap ?? base.colormap }, sym.breaks.length + 1);
    return { ...base, colormap, breaks: sym.breaks, colors };
  }
  const min = sym.min ?? base.min;
  const max = sym.max ?? base.max;
  return { ...base, colormap, min, max: max > min ? max : min + 1, breaks: undefined, colors: undefined };
}

/** The colour (RGB) a ramp gives a value, honouring class breaks. */
export function rampColorAt(ramp: RasterRamp, value: number, table = rampTable(colormapColors(ramp.colormap) ?? COLORMAPS.viridis!)): [number, number, number] {
  if (ramp.breaks?.length && ramp.colors?.length === ramp.breaks.length + 1) {
    let k = 0;
    while (k < ramp.breaks.length && value >= ramp.breaks[k]!) k++;
    const h = ramp.colors[k]!.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const t = (value - ramp.min) / (ramp.max - ramp.min || 1);
  const i = Math.max(0, Math.min(255, Math.round(t * 255)));
  return [table[i * 3]!, table[i * 3 + 1]!, table[i * 3 + 2]!];
}

/**
 * A 256-entry RGBA lookup for frames decoded against `levelsOf` (their bytes are positions 0-255 on its min-max): entry
 * i is the colour `display` gives the value at level i. Restyling an animated layer only swaps this table, so nothing
 * is fetched or decoded again.
 */
export function displayLUT(display: RasterRamp, levelsOf: Pick<RasterRamp, "min" | "max">): Uint8Array {
  const table = rampTable(colormapColors(display.colormap) ?? COLORMAPS.viridis!);
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const value = levelsOf.min + ((levelsOf.max - levelsOf.min) * i) / 255;
    out.set(rampColorAt(display, value, table), i * 4);
    out[i * 4 + 3] = 255;
  }
  return out;
}

/** Values back from a decoded frame's levels (only pixels with data), at most `max`, for raster stats. */
export function levelValues(data: Uint8Array, levelsOf: Pick<RasterRamp, "min" | "max">, max = 50000): number[] {
  const pixels = data.length / 2;
  const stride = Math.max(1, Math.floor(pixels / max));
  const out: number[] = [];
  const span = levelsOf.max - levelsOf.min;
  for (let i = 0; i < pixels; i += stride) {
    if (data[i * 2 + 1]! < 128) continue;
    out.push(levelsOf.min + (span * data[i * 2]!) / 255);
  }
  return out;
}

/** A histogram of values in `bins` equal bins from `min` to `max` (values outside are clamped into the end bins). */
export function histogram(sorted: number[], min: number, max: number, bins = 32): number[] {
  const out = new Array<number>(bins).fill(0);
  const span = max - min || 1;
  for (const v of sorted) out[Math.max(0, Math.min(bins - 1, Math.floor(((v - min) / span) * bins)))]!++;
  return out;
}
