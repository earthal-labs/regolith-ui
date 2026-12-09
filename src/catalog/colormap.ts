import type { PortolanAsset, PortolanItem } from "./types";

/**
 * Colour ramps for single-band rasters, sampled from the matplotlib / ColorBrewer maps of the same name
 * (the names STAC's `render:colormap_name` uses). A `_r` suffix reverses a ramp.
 */
export const COLORMAPS: Record<string, string[]> = {
  viridis: ["#440154", "#482878", "#3e4989", "#31688e", "#26828e", "#1f9e89", "#35b779", "#6ece58", "#b5de2b", "#fde725"],
  plasma: ["#0d0887", "#47039f", "#7301a8", "#9c179e", "#bd3786", "#d8576b", "#ed7953", "#fa9e3b", "#fdc926", "#f0f921"],
  inferno: ["#000004", "#1b0c41", "#4a0c6b", "#781c6d", "#a52c60", "#cf4446", "#ed6925", "#fb9b06", "#f7d13d", "#fcffa4"],
  magma: ["#000004", "#180f3d", "#440f76", "#721f81", "#9e2f7f", "#cd4071", "#f1605d", "#fd9668", "#feca8d", "#fcfdbf"],
  turbo: ["#30123b", "#4662d7", "#36aaf9", "#1ae4b6", "#72fe5e", "#c8ef34", "#faba39", "#f66b19", "#ca2a04", "#7a0403"],
  cividis: ["#00224e", "#123570", "#3b496c", "#575d6d", "#707173", "#8a8678", "#a59c74", "#c3b369", "#e1cc55", "#fee838"],
  greys: ["#ffffff", "#f0f0f0", "#d9d9d9", "#bdbdbd", "#969696", "#737373", "#525252", "#252525", "#000000"],
  gray: ["#000000", "#ffffff"],
  blues: ["#f7fbff", "#deebf7", "#c6dbef", "#9ecae1", "#6baed6", "#4292c6", "#2171b5", "#08519c", "#08306b"],
  greens: ["#f7fcf5", "#e5f5e0", "#c7e9c0", "#a1d99b", "#74c476", "#41ab5d", "#238b45", "#006d2c", "#00441b"],
  reds: ["#fff5f0", "#fee0d2", "#fcbba1", "#fc9272", "#fb6a4a", "#ef3b2c", "#cb181d", "#a50f15", "#67000d"],
  ylorrd: ["#ffffcc", "#ffeda0", "#fed976", "#feb24c", "#fd8d3c", "#fc4e2a", "#e31a1c", "#bd0026", "#800026"],
  ylgnbu: ["#ffffd9", "#edf8b1", "#c7e9b4", "#7fcdbb", "#41b6c4", "#1d91c0", "#225ea8", "#253494", "#081d58"],
  rdylbu: ["#a50026", "#d73027", "#f46d43", "#fdae61", "#fee090", "#e0f3f8", "#abd9e9", "#74add1", "#4575b4", "#313695"],
  rdbu: ["#67001f", "#b2182b", "#d6604d", "#f4a582", "#fddbc7", "#d1e5f0", "#92c5de", "#4393c3", "#2166ac", "#053061"],
  rdylgn: ["#a50026", "#d73027", "#f46d43", "#fdae61", "#fee08b", "#d9ef8b", "#a6d96a", "#66bd63", "#1a9850", "#006837"],
  spectral: ["#9e0142", "#d53e4f", "#f46d43", "#fdae61", "#fee08b", "#e6f598", "#abdda4", "#66c2a5", "#3288bd", "#5e4fa2"],
  coolwarm: ["#3b4cc0", "#6788ee", "#9abbff", "#c9d7f0", "#edd1c2", "#f7a889", "#e26952", "#b40426"],
  terrain: ["#333399", "#0294fa", "#24d36d", "#ffff99", "#bba26e", "#ffffff"],
};

/** The colours of a named ramp (case-insensitive, `_r` reverses), or undefined if unknown. */
export function colormapColors(name: string): string[] | undefined {
  const lower = name.toLowerCase();
  const reversed = lower.endsWith("_r");
  const colors = COLORMAPS[reversed ? lower.slice(0, -2) : lower];
  return colors ? (reversed ? [...colors].reverse() : colors) : undefined;
}

/** How to colour a single-band raster: a ramp stretched over a value range. */
export interface RasterRamp {
  colormap: string;
  min: number;
  max: number;
  /** Pixel value that means "no data"; drawn transparent (as is NaN). */
  nodata?: number;
  /** Applied to stored values before colouring: value * scale + offset. */
  scale?: number;
  offset?: number;
  unit?: string;
  /** Class breaks (ascending): where each colour after the first starts. With them the ramp is drawn in steps. */
  breaks?: number[];
  /** One colour per class (breaks + 1), used with `breaks`. */
  colors?: string[];
}

interface Band {
  nodata?: number | string;
  scale?: number;
  offset?: number;
  unit?: string;
  statistics?: { minimum?: number; maximum?: number; mean?: number; stddev?: number };
}

function bandsOf(asset: PortolanAsset): Band[] {
  const raw = asset.raw as Record<string, unknown>;
  const bands = raw.bands ?? raw["raster:bands"] ?? raw["eo:bands"];
  return Array.isArray(bands) ? (bands as Band[]) : [];
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * A ramp for a single-band COG from its STAC metadata: `render:colormap_name` (default viridis), `render:rescale`, or
 * else the band's `statistics` (minimum and maximum), `nodata`, `scale`, `offset` and `unit`. Undefined for multi-band
 * or `visual` COGs, classified rasters (they carry their own colours), and when no range is known.
 */
export function rasterRamp(asset: PortolanAsset, defaults: { colormap?: string } = {}): RasterRamp | undefined {
  if (asset.roles.includes("visual") || asset.classes) return undefined;
  const bands = bandsOf(asset);
  if (bands.length > 1) return undefined;
  const raw = asset.raw as Record<string, unknown>;
  const band = bands[0] ?? {};
  const rescale = Array.isArray(raw["render:rescale"]) ? (raw["render:rescale"] as unknown[])[0] : undefined;
  const min = num(Array.isArray(rescale) ? rescale[0] : undefined) ?? num(band.statistics?.minimum);
  const max = num(Array.isArray(rescale) ? rescale[1] : undefined) ?? num(band.statistics?.maximum);
  if (min === undefined || max === undefined) return undefined;
  const name = typeof raw["render:colormap_name"] === "string" ? (raw["render:colormap_name"] as string) : (defaults.colormap ?? "viridis");
  const nodata = band.nodata === "nan" ? undefined : num(band.nodata ?? raw.nodata);
  return {
    colormap: colormapColors(name) ? name : "viridis",
    min,
    max: max === min ? min + 1 : max,
    nodata,
    scale: num(band.scale),
    offset: num(band.offset),
    unit: typeof band.unit === "string" ? band.unit : undefined,
  };
}

/** One ramp for a whole time series: the first ramp's colours and nodata, stretched over every step's range. */
export function seriesRamp(ramps: (RasterRamp | undefined)[]): RasterRamp | undefined {
  const known = ramps.filter((r): r is RasterRamp => !!r);
  if (known.length === 0) return undefined;
  return { ...known[0]!, min: Math.min(...known.map((r) => r.min)), max: Math.max(...known.map((r) => r.max)) };
}

/** The first single-band COG of an item: its `data` GeoTIFF, else any GeoTIFF. */
function itemCog(item: PortolanItem): PortolanAsset | undefined {
  const tiff = (a: PortolanAsset) => /tiff/i.test(a.type ?? "") || /\.tiff?(\?|#|$)/i.test(a.href);
  return item.assets.find((a) => a.roles.includes("data") && tiff(a)) ?? item.assets.find(tiff);
}

/** The ramp for a time series of COGs: one range over every item, so steps are comparable. */
export function itemsRamp(items: PortolanItem[]): RasterRamp | undefined {
  return seriesRamp(items.map((i) => itemCog(i)).map((a) => (a ? rasterRamp(a) : undefined)));
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** A 256-entry RGB lookup table for a ramp's colours. */
export function rampTable(colors: string[]): Uint8Array {
  const rgb = colors.map(hexToRgb);
  const table = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (rgb.length - 1);
    const j = Math.min(rgb.length - 2, Math.floor(t));
    const f = t - j;
    for (let k = 0; k < 3; k++) table[i * 3 + k] = Math.round(rgb[j]![k]! + (rgb[j + 1]![k]! - rgb[j]![k]!) * f);
  }
  return table;
}

/** A per-pixel colouring function for a ramp: value to RGBA, with nodata and NaN transparent. */
export function rampColorFunction(ramp: RasterRamp): (pixel: ArrayLike<number>, color: Uint8ClampedArray) => void {
  const table = rampTable(colormapColors(ramp.colormap) ?? COLORMAPS.viridis!);
  const span = ramp.max - ramp.min;
  const classes = ramp.breaks?.length && ramp.colors?.length === ramp.breaks.length + 1 ? ramp.colors.map(hexToRgb) : undefined;
  return (pixel, color) => {
    const stored = pixel[0];
    if (stored === undefined || Number.isNaN(stored) || (ramp.nodata !== undefined && stored === ramp.nodata)) {
      color[3] = 0;
      return;
    }
    const value = stored * (ramp.scale ?? 1) + (ramp.offset ?? 0);
    if (classes) {
      let k = 0;
      while (k < ramp.breaks!.length && value >= ramp.breaks![k]!) k++;
      const c = classes[k]!;
      color[0] = c[0];
      color[1] = c[1];
      color[2] = c[2];
      color[3] = 255;
      return;
    }
    const i = Math.max(0, Math.min(255, Math.round(((value - ramp.min) / span) * 255)));
    color[0] = table[i * 3]!;
    color[1] = table[i * 3 + 1]!;
    color[2] = table[i * 3 + 2]!;
    color[3] = 255;
  };
}

/** The legend stops for a ramp: five evenly spaced values with their colours. */
export function rampLegend(ramp: RasterRamp): { value: number; color: string }[] {
  const table = rampTable(colormapColors(ramp.colormap) ?? COLORMAPS.viridis!);
  return [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const i = Math.round(t * 255);
    const hex = (n: number) => n.toString(16).padStart(2, "0");
    return { value: ramp.min + (ramp.max - ramp.min) * t, color: `#${hex(table[i * 3]!)}${hex(table[i * 3 + 1]!)}${hex(table[i * 3 + 2]!)}` };
  });
}
