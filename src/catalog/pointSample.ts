import type { RasterRamp } from "./colormap";
import type { FetchLike } from "./load";
import { MERCATOR_CODES } from "./rasterFrames";

/** One value of a raster time series at a point. `value` is null where the file has no data there. */
export interface PointValue {
  time: string;
  value: number | null;
}

type Tiff = Awaited<ReturnType<typeof import("geotiff").fromArrayBuffer>>;

/** Lon/lat to Web Mercator metres. */
export function toMercator(lon: number, lat: number): [number, number] {
  const R = 6378137;
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  return [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360))];
}

/**
 * The pixel holding a point, for an image covering `bounds` ([west, south, east, north], in its own CRS) at
 * `width` x `height` pixels; undefined outside it.
 */
export function pixelAt(bounds: readonly number[], width: number, height: number, x: number, y: number): [number, number] | undefined {
  const [w, s, e, n] = bounds as [number, number, number, number];
  if (x < w || x > e || y < s || y > n || e <= w || n <= s) return undefined;
  const col = Math.min(width - 1, Math.floor(((x - w) / (e - w)) * width));
  const row = Math.min(height - 1, Math.floor(((n - y) / (n - s)) * height));
  return [col, row];
}

/** Value after the ramp's scale and offset, or null for nodata or NaN. */
export function physicalValue(raw: number | undefined, ramp: Pick<RasterRamp, "scale" | "offset" | "nodata">, fileNodata: number | null): number | null {
  if (raw === undefined || Number.isNaN(raw)) return null;
  if ((ramp.nodata !== undefined && raw === ramp.nodata) || (fileNodata !== null && raw === fileNodata)) return null;
  return raw * (ramp.scale ?? 1) + (ramp.offset ?? 0);
}

/**
 * A geotiff.js client that reads through the app's own fetch, so signed URLs, tokens and test fetches apply, and only
 * the byte ranges geotiff.js asks for come over the network.
 */
async function openTiff(href: string, fetchFn: FetchLike, signal?: AbortSignal): Promise<Tiff> {
  const { fromCustomClient } = await import("geotiff");
  const client = {
    url: href,
    async request({ headers, signal: s }: { headers?: HeadersInit; signal?: AbortSignal } = {}) {
      const response = await fetchFn(href, { headers, signal: s ?? signal });
      return {
        get ok() {
          return response.ok;
        },
        get status() {
          return response.status;
        },
        getHeader: (name: string) => response.headers.get(name) ?? undefined,
        getData: () => response.arrayBuffer(),
      };
    },
  };
  return fromCustomClient(client as never, { allowFullFile: true }, signal) as Promise<Tiff>;
}

const opened = new Map<string, Promise<Tiff>>();
const MAX_OPEN = 400;

/** Open (once, then cached) a GeoTIFF for point reads. */
function tiffFor(href: string, fetchFn: FetchLike): Promise<Tiff> {
  let p = opened.get(href);
  if (!p) {
    p = openTiff(href, fetchFn);
    p.catch(() => opened.delete(href));
    if (opened.size >= MAX_OPEN) opened.delete(opened.keys().next().value!);
    opened.set(href, p);
  }
  return p;
}

/**
 * The value of band 1 of a GeoTIFF at a lon/lat, read with HTTP range requests (the header, then the one tile or
 * strip holding the point). Web Mercator and lon/lat files are understood; other projections, and points outside the
 * image, give null.
 */
export async function sampleCogAt(
  href: string,
  lon: number,
  lat: number,
  ramp: Pick<RasterRamp, "scale" | "offset" | "nodata">,
  fetchFn: FetchLike = fetch,
): Promise<number | null> {
  const tiff = await tiffFor(href, fetchFn);
  const image = await tiff.getImage(0);
  const keys = image.getGeoKeys() ?? {};
  const epsg = Number(keys.ProjectedCSTypeGeoKey ?? 0) || Number(keys.GeographicTypeGeoKey ?? 0);
  const [x, y] = MERCATOR_CODES.has(epsg) ? toMercator(lon, lat) : epsg === 4326 || epsg === 0 ? [lon, lat] : [NaN, NaN];
  if (Number.isNaN(x)) return null;
  const px = pixelAt(image.getBoundingBox(), image.getWidth(), image.getHeight(), x, y);
  if (!px) return null;
  const [col, row] = px;
  const read = (await image.readRasters({ window: [col, row, col + 1, row + 1], samples: [0] })) as unknown as ArrayLike<number>[];
  return physicalValue(read[0]?.[0], ramp, image.getGDALNoData() ?? null);
}

/**
 * A point's values through a time series: one read per step, a few at a time. Steps that fail to read come back as
 * null rather than failing the whole series.
 */
export async function samplePointSeries(
  hrefs: Map<string, string>,
  lon: number,
  lat: number,
  ramp: Pick<RasterRamp, "scale" | "offset" | "nodata">,
  fetchFn: FetchLike = fetch,
  { concurrency = 6, signal }: { concurrency?: number; signal?: AbortSignal } = {},
): Promise<PointValue[]> {
  const entries = [...hrefs.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const out: PointValue[] = entries.map(([time]) => ({ time, value: null }));
  let next = 0;
  const worker = async () => {
    while (next < entries.length) {
      signal?.throwIfAborted();
      const i = next++;
      out[i]!.value = await sampleCogAt(entries[i]![1], lon, lat, ramp, fetchFn).catch(() => null);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, worker));
  signal?.throwIfAborted();
  return out;
}
