import type { RasterRamp } from "./colormap";
import { frameLevels, overviewFor } from "./rasterFrames";

/** What to read from one GeoTIFF. Plain data, so it can cross to a worker. */
export interface TiffRequest {
  /** 0-based bands to read. */
  samples: number[];
  /** Read the smallest overview at least this wide (the full image when none is). */
  minWidth?: number;
  /** Turn the first sample into ramp levels (RasterFrame.data) instead of returning raw bands. */
  levels?: RasterRamp;
}

export interface TiffResult {
  width: number;
  height: number;
  /** The full image's width; differs from `width` when an overview was read. */
  fullWidth: number;
  /** [west, south, east, north] of the full image, in the file's CRS. */
  bounds: [number, number, number, number];
  /** ProjectedCSTypeGeoKey, or GeographicTypeGeoKey when there is none (0 when neither). */
  epsg: number;
  projected: boolean;
  samplesPerPixel: number;
  nodata: number | null;
  /** The requested bands, raw (absent when `levels` was given). */
  bands?: ArrayLike<number>[];
  /** Ramp levels, two bytes a pixel (only when `levels` was given). */
  levels?: Uint8Array;
}

/**
 * Parse a whole GeoTIFF and read bands from it. Runs in the decode worker (tiffWorker.ts) and, where workers can't
 * start, on the main thread: the same code either way.
 */
export async function readTiff(buffer: ArrayBuffer, request: TiffRequest): Promise<TiffResult> {
  const { fromArrayBuffer } = await import("geotiff");
  const tiff = await fromArrayBuffer(buffer);
  const full = await tiff.getImage(0);
  const keys = full.getGeoKeys() ?? {};
  const projected = Number(keys.ProjectedCSTypeGeoKey ?? 0);
  const epsg = projected || Number(keys.GeographicTypeGeoKey ?? 0);
  const samplesPerPixel = full.getSamplesPerPixel();
  const nodata = full.getGDALNoData() ?? null;
  const [w, s, e, n] = full.getBoundingBox();
  const base = {
    fullWidth: full.getWidth(),
    bounds: [w!, s!, e!, n!] as [number, number, number, number],
    epsg,
    projected: !!projected,
    samplesPerPixel,
    nodata,
  };
  const bad = request.samples.find((b) => b < 0 || b >= samplesPerPixel);
  if (bad !== undefined) throw new Error(`the file has no band ${bad + 1}`);
  const image = request.minWidth ? await overviewFor(tiff, full, request.minWidth) : full;
  const read = (await image.readRasters({ samples: request.samples })) as unknown as ArrayLike<number>[];
  const size = { width: image.getWidth(), height: image.getHeight() };
  if (request.levels) {
    return { ...base, ...size, levels: frameLevels(read[0]!, { ...request.levels, nodata: request.levels.nodata ?? nodata ?? undefined }) };
  }
  return { ...base, ...size, bands: read };
}

/** The buffers in a result, to transfer rather than copy. */
export function transferables(result: TiffResult): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  if (result.levels) out.push(result.levels.buffer as ArrayBuffer);
  for (const b of result.bands ?? []) if (ArrayBuffer.isView(b) && b.buffer instanceof ArrayBuffer) out.push(b.buffer);
  return out;
}
