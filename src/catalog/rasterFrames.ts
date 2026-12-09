import type { FetchLike } from "./load";
import { colormapColors, rampTable, type RasterRamp } from "./colormap";

/** A decoded raster frame, ready to upload as a two-channel texture. */
export interface RasterFrame {
  width: number;
  height: number;
  /**
   * Two bytes per pixel: the value's position on the ramp (0-255, premultiplied by coverage) and coverage (255 for
   * data, 0 for nodata), so linear filtering softens edges without mixing in nodata.
   */
  data: Uint8Array;
  /** [west, south, east, north] in Web Mercator metres. */
  bounds: [number, number, number, number];
  /** The file's full width when this frame was read from a smaller overview. */
  fullWidth?: number;
}

/** Turn raw band values into ramp positions and coverage. */
export function frameLevels(values: ArrayLike<number>, ramp: RasterRamp): Uint8Array {
  const out = new Uint8Array(values.length * 2);
  const scale = ramp.scale ?? 1;
  const offset = ramp.offset ?? 0;
  const span = ramp.max - ramp.min || 1;
  for (let i = 0; i < values.length; i++) {
    const raw = values[i]!;
    if (Number.isNaN(raw) || (ramp.nodata !== undefined && raw === ramp.nodata)) continue;
    const t = (raw * scale + offset - ramp.min) / span;
    out[i * 2] = Math.round(Math.max(0, Math.min(1, t)) * 255);
    out[i * 2 + 1] = 255;
  }
  return out;
}

const MERCATOR_CODES = new Set([3857, 900913, 3785, 102100]);

/**
 * Fetch a small single-band Web Mercator COG whole and decode its full-resolution image into a RasterFrame. Throws for
 * other projections: the animated layer draws one flat quad, so it can't reproject.
 */
/**
 * Decode one frame. With `minWidth`, read the file's smallest overview at least that wide (the full image when none
 * is): a national grid seen whole on a laptop needs about half of a 2 km grid's pixels, and decoding is the slow part.
 */
export async function decodeRasterFrame(
  href: string,
  ramp: RasterRamp,
  fetchFn: FetchLike = fetch,
  signal?: AbortSignal,
  minWidth?: number,
): Promise<RasterFrame> {
  const response = await fetchFn(href, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { fromArrayBuffer } = await import("geotiff");
  const tiff = await fromArrayBuffer(await response.arrayBuffer(), signal);
  const image = await tiff.getImage(0);
  const keys = image.getGeoKeys() ?? {};
  const code = Number(keys.ProjectedCSTypeGeoKey ?? 0);
  if (!MERCATOR_CODES.has(code)) throw new Error(`it is in EPSG:${code || keys.GeographicTypeGeoKey || "?"}, not Web Mercator (EPSG:3857)`);
  const read = minWidth ? await overviewFor(tiff, image, minWidth) : image;
  const [band] = (await read.readRasters({ samples: [0], signal })) as unknown as ArrayLike<number>[];
  const nodata = ramp.nodata ?? image.getGDALNoData() ?? undefined;
  const [w, s, e, n] = image.getBoundingBox();
  return {
    width: read.getWidth(),
    height: read.getHeight(),
    data: frameLevels(band!, { ...ramp, nodata }),
    bounds: [w!, s!, e!, n!],
    ...(read === image ? {} : { fullWidth: image.getWidth() }),
  };
}

type Sized = { getWidth(): number; getSamplesPerPixel(): number };

/** The smallest of a file's images (full size and overviews) at least `minWidth` wide with the same bands, else the full one. */
export async function overviewFor<I extends Sized>(
  tiff: { getImageCount(): Promise<number>; getImage(i: number): Promise<I> },
  full: I,
  minWidth: number,
): Promise<I> {
  let best = full;
  const count = await tiff.getImageCount();
  for (let i = 1; i < count; i++) {
    const image = await tiff.getImage(i);
    if (image.getSamplesPerPixel() !== full.getSamplesPerPixel()) continue;
    if (image.getWidth() >= minWidth && image.getWidth() < best.getWidth()) best = image;
  }
  return best;
}

/** A ramp as 256 RGBA pixels, for a lookup texture. */
export function rampRGBA(ramp: RasterRamp): Uint8Array {
  const rgb = rampTable(colormapColors(ramp.colormap) ?? colormapColors("viridis")!);
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    out.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
    out[i * 4 + 3] = 255;
  }
  return out;
}
