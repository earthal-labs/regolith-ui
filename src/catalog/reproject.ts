import { rampColorFunction, type RasterRamp } from "./colormap";
import { crsConverter, type CrsConverter, type CrsDefinition } from "./crs";
import { overviewFor } from "./rasterFrames";

/** Largest side, in pixels, of a raster warped to Web Mercator in the browser. */
export const MAX_WARP_SIZE = 2048;
/** Most pixels read for one warp: past this a file without small enough overviews would be downloaded whole. */
export const MAX_WARP_READ_PIXELS = 16_000_000;
/** Overview width read for warping: enough for a screen, far less than a national raster's full size. */
export const WARP_READ_WIDTH = 1024;

const R = 6378137;
const MAX_LAT = 85.0511287798066;

const toMercator = ([lon, lat]: [number, number]): [number, number] => {
  const phi = (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180;
  return [(lon * Math.PI * R) / 180, R * Math.log(Math.tan(Math.PI / 4 + phi / 2))];
};
const fromMercator = ([x, y]: [number, number]): [number, number] => [
  (x / R) * (180 / Math.PI),
  (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI),
];

/** A raster read from a file: its pixels' extent in the file's CRS, and the bands. */
export interface SourceRaster {
  width: number;
  height: number;
  /** [west, south, east, north] in the file's CRS. */
  bounds: [number, number, number, number];
  bands: ArrayLike<number>[];
  nodata: number | null;
  /** A palette (GeoTIFF ColorMap: all reds, then greens, then blues, 0-65535), for single-band palette files. */
  colorMap?: ArrayLike<number>;
}

/** The Web Mercator grid a raster is warped onto. */
export interface WarpGrid {
  width: number;
  height: number;
  /** [west, south, east, north] in Web Mercator metres. */
  bounds: [number, number, number, number];
  /** Image corners in lon/lat: top left, top right, bottom right, bottom left (a map image source's order). */
  corners: [[number, number], [number, number], [number, number], [number, number]];
}

/**
 * The Web Mercator box covering a raster's extent, traced along its edges (a projected rectangle's edges curve), and a
 * grid over it whose longest side matches the source's, capped at `maxSize`.
 */
export function warpGrid(source: Pick<SourceRaster, "width" | "height" | "bounds">, crs: CrsConverter, maxSize = MAX_WARP_SIZE): WarpGrid {
  const [w, s, e, n] = source.bounds;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    for (const p of [
      [w + (e - w) * f, s],
      [w + (e - w) * f, n],
      [w, s + (n - s) * f],
      [e, s + (n - s) * f],
    ] as [number, number][]) {
      const lonLat = crs.inverse(p);
      if (!Number.isFinite(lonLat[0]) || !Number.isFinite(lonLat[1])) continue;
      const [x, y] = toMercator(lonLat);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (!(maxX > minX && maxY > minY)) throw new Error("its extent could not be projected to Web Mercator");
  const longest = Math.max(64, Math.min(maxSize, Math.max(source.width, source.height)));
  const aspect = (maxX - minX) / (maxY - minY);
  const width = Math.max(1, Math.round(aspect >= 1 ? longest : longest * aspect));
  const height = Math.max(1, Math.round(aspect >= 1 ? longest / aspect : longest));
  const [west, north] = fromMercator([minX, maxY]);
  const [east, south] = fromMercator([maxX, minY]);
  return {
    width,
    height,
    bounds: [minX, minY, maxX, maxY],
    corners: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ],
  };
}

/**
 * For each pixel of the grid, the index of the source pixel under its centre (nearest neighbour), or -1 outside the
 * source. The CRS is evaluated exactly every `step` pixels and interpolated between: a few thousand projections
 * instead of millions, with sub-pixel error for regional rasters.
 */
export function warpIndices(source: Pick<SourceRaster, "width" | "height" | "bounds">, grid: WarpGrid, crs: CrsConverter, step = 16): Int32Array {
  const [w, s, e, n] = source.bounds;
  const sx = source.width / (e - w);
  const sy = source.height / (n - s);
  const [gx0, gy0, gx1, gy1] = grid.bounds;
  const px = (gx1 - gx0) / grid.width;
  const py = (gy1 - gy0) / grid.height;
  // Source pixel position of grid point (col, row), NaN where the CRS can't take it.
  const at = (col: number, row: number): [number, number] => {
    const lonLat = fromMercator([gx0 + col * px, gy1 - row * py]);
    const [x, y] = crs.forward(lonLat);
    return Number.isFinite(x) && Number.isFinite(y) ? [(x - w) * sx, (n - y) * sy] : [NaN, NaN];
  };
  const cols = Math.ceil(grid.width / step) + 1;
  const rows = Math.ceil(grid.height / step) + 1;
  const nodeX = new Float64Array(cols * rows);
  const nodeY = new Float64Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [x, y] = at(Math.min(c * step, grid.width), Math.min(r * step, grid.height));
      nodeX[r * cols + c] = x;
      nodeY[r * cols + c] = y;
    }
  }
  const out = new Int32Array(grid.width * grid.height).fill(-1);
  for (let row = 0; row < grid.height; row++) {
    const cy = row + 0.5;
    const r = Math.min(rows - 2, Math.floor(cy / step));
    const fy = (cy - r * step) / Math.max(1e-9, Math.min(step, grid.height - r * step));
    for (let col = 0; col < grid.width; col++) {
      const cx = col + 0.5;
      const c = Math.min(cols - 2, Math.floor(cx / step));
      const fx = (cx - c * step) / Math.max(1e-9, Math.min(step, grid.width - c * step));
      const i00 = r * cols + c;
      const i10 = i00 + 1;
      const i01 = i00 + cols;
      const i11 = i01 + 1;
      let x = (nodeX[i00]! * (1 - fx) + nodeX[i10]! * fx) * (1 - fy) + (nodeX[i01]! * (1 - fx) + nodeX[i11]! * fx) * fy;
      let y = (nodeY[i00]! * (1 - fx) + nodeY[i10]! * fx) * (1 - fy) + (nodeY[i01]! * (1 - fx) + nodeY[i11]! * fx) * fy;
      // A cell touching the edge of what the CRS can project: compute this pixel exactly.
      if (Number.isNaN(x) || Number.isNaN(y)) [x, y] = at(cx, cy);
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix >= 0 && iy >= 0 && ix < source.width && iy < source.height) out[row * grid.width + col] = iy * source.width + ix;
    }
  }
  return out;
}

/** Low and high values of a band (2nd and 98th percentile of a sample), skipping nodata, for a plain stretch. */
function stretchOf(band: ArrayLike<number>, nodata: number | null): [number, number] {
  const sample: number[] = [];
  const every = Math.max(1, Math.floor(band.length / 20000));
  for (let i = 0; i < band.length; i += every) {
    const v = band[i]!;
    if (!Number.isNaN(v) && v !== nodata) sample.push(v);
  }
  if (sample.length === 0) return [0, 1];
  sample.sort((a, b) => a - b);
  const lo = sample[Math.floor(sample.length * 0.02)]!;
  const hi = sample[Math.floor(sample.length * 0.98)]!;
  return hi > lo ? [lo, hi] : [lo, lo + 1];
}

/**
 * Colour warped pixels: a ramp for single-band data when one is given, the file's palette, its own red, green and blue
 * (and alpha) bands, or else grey stretched over the values. Nodata, NaN and pixels outside the source are transparent.
 */
export function colorWarped(source: SourceRaster, indices: Int32Array, ramp?: RasterRamp): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(indices.length * 4);
  const { bands, nodata } = source;
  const first = bands[0]!;
  const color = new Uint8ClampedArray(4);
  const pixel = [0];
  const isNodata = (v: number) => Number.isNaN(v) || (nodata !== null && v === nodata);

  if (bands.length >= 3) {
    const ranges = bands.slice(0, 3).map((b) => {
      const [lo, hi] = stretchOf(b, nodata);
      return hi <= 255 && lo >= 0 ? ([0, 255] as [number, number]) : ([lo, hi] as [number, number]);
    });
    const alpha = bands[3];
    for (let i = 0; i < indices.length; i++) {
      const k = indices[i]!;
      if (k < 0 || isNodata(first[k]!)) continue;
      for (let b = 0; b < 3; b++) {
        const [lo, hi] = ranges[b]!;
        rgba[i * 4 + b] = ((bands[b]![k]! - lo) / (hi - lo)) * 255;
      }
      rgba[i * 4 + 3] = alpha ? alpha[k]! : 255;
    }
    return rgba;
  }

  const paint = ramp && !source.colorMap ? rampColorFunction({ ...ramp, nodata: ramp.nodata ?? nodata ?? undefined }) : undefined;
  const palette = source.colorMap;
  const entries = palette ? palette.length / 3 : 0;
  const [lo, hi] = paint || palette ? [0, 1] : stretchOf(first, nodata);
  for (let i = 0; i < indices.length; i++) {
    const k = indices[i]!;
    if (k < 0) continue;
    const v = first[k]!;
    if (isNodata(v)) continue;
    if (paint) {
      pixel[0] = v;
      color[3] = 0;
      paint(pixel, color);
      rgba.set(color, i * 4);
    } else if (palette) {
      if (v < 0 || v >= entries) continue;
      rgba[i * 4] = palette[v]! / 257;
      rgba[i * 4 + 1] = palette[entries + v]! / 257;
      rgba[i * 4 + 2] = palette[2 * entries + v]! / 257;
      rgba[i * 4 + 3] = 255;
    } else {
      const g = ((v - lo) / (hi - lo)) * 255;
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = 255;
    }
  }
  return rgba;
}

/** A raster warped to Web Mercator: the grid and, per grid pixel, the source pixel it shows. */
export interface WarpedRaster {
  source: SourceRaster;
  grid: WarpGrid;
  indices: Int32Array;
  /** The file's full width, to say how much detail the overview gave up. */
  fullWidth: number;
}

/**
 * Read a GeoTIFF over range requests (an overview about a screen wide, not the whole file) and warp it from `crs` to
 * Web Mercator. Colour the result with `colorWarped`, which is cheap, so symbology changes don't read the file again.
 */
export async function warpCog(
  href: string,
  crs: CrsDefinition,
  options: { requestInit?: RequestInit; readWidth?: number; maxReadPixels?: number; signal?: AbortSignal } = {},
): Promise<WarpedRaster> {
  const [{ fromUrl }, converter] = await Promise.all([import("geotiff"), crsConverter(crs)]);
  const tiff = await fromUrl(
    href,
    { ...(options.requestInit?.headers ? { headers: options.requestInit.headers as Record<string, string> } : {}) },
    options.signal,
  );
  const full = await tiff.getImage(0);
  const image = await overviewFor(tiff, full, options.readWidth ?? WARP_READ_WIDTH);
  if (image.getWidth() * image.getHeight() > (options.maxReadPixels ?? MAX_WARP_READ_PIXELS)) {
    throw new Error(`it is ${full.getWidth()} × ${full.getHeight()} pixels with no overview small enough to read in the browser; add overviews`);
  }
  const [w, s, e, n] = full.getBoundingBox();
  const samples = Math.min(full.getSamplesPerPixel(), 4);
  const bands = (await image.readRasters({ samples: [...Array(samples).keys()], signal: options.signal })) as unknown as ArrayLike<number>[];
  const colorMap = samples === 1 && full.fileDirectory.hasTag("ColorMap") ? ((await full.fileDirectory.loadValue("ColorMap")) as ArrayLike<number>) : undefined;
  const source: SourceRaster = {
    width: image.getWidth(),
    height: image.getHeight(),
    bounds: [w!, s!, e!, n!],
    bands,
    nodata: full.getGDALNoData() ?? null,
    ...(colorMap ? { colorMap } : {}),
  };
  const grid = warpGrid(source, converter);
  return { source, grid, indices: warpIndices(source, grid, converter), fullWidth: full.getWidth() };
}
