// Nothing is imported here but types: the library loads this file on its own, the first time a raster with no listed
// projection is shown or checked, so a catalog that lists its projections never downloads it.
import type { FetchLike } from "./load";

/** What a GeoTIFF says about its own projection, from the GeoKeys in its header. */
export interface TiffProjection {
  /** The EPSG code of its projected system, else of its geographic one. Absent when the file defines its own system. */
  epsg?: number;
  /** Whether it is Web Mercator, the one projection the map draws tile by tile. */
  webMercator: boolean;
}

export interface TiffProjectionOptions {
  fetch?: FetchLike;
  signal?: AbortSignal;
}

/** The first read: the size a COG reader asks for first, so the browser can answer both from one cached response. */
const HEADER_BYTES = 65_536;
/** A later read, when the directory or its values sit outside the header: three at most (its count, its table, the keys). */
const EXTRA_BYTES = 16_384;

const GEO_KEY_DIRECTORY = 34735;
const GEOGRAPHIC_TYPE = 2048;
const PROJECTED_TYPE = 3072;
const USER_DEFINED = 32767;
/** The Web Mercator codes a GeoKey can hold (16 bits): the ones of `WEB_MERCATOR_CODES` in crs.ts that fit. */
const WEB_MERCATOR = [3857, 3785];

interface Chunk {
  start: number;
  bytes: DataView;
}

/**
 * Read a GeoTIFF's own projection from its header, over one small range request (a few more when the file keeps its
 * directory elsewhere). For a raster the catalog lists no projection for: the map draws those as Web Mercator, and this
 * says whether the file agrees. Undefined when it can't tell: no GeoKeys, not a TIFF, unreachable, or a server that
 * ignores range requests. Never throws.
 */
export async function readTiffProjection(href: string, options: TiffProjectionOptions = {}): Promise<TiffProjection | undefined> {
  const doFetch: FetchLike = options.fetch ?? globalThis.fetch.bind(globalThis);
  const chunks: Chunk[] = [];

  /** `length` bytes at `offset`: from what is already read, else one more range request. */
  const read = async (offset: number, length: number): Promise<DataView | undefined> => {
    const have = chunks.find((c) => offset >= c.start && offset + length <= c.start + c.bytes.byteLength);
    if (have) return new DataView(have.bytes.buffer, have.bytes.byteOffset + offset - have.start, length);
    const size = Math.max(length, chunks.length === 0 ? HEADER_BYTES : EXTRA_BYTES);
    const response = await doFetch(href, { signal: options.signal, headers: { Range: `bytes=${offset}-${offset + size - 1}` } });
    // A file no longer than the read may come back whole (200); anything else that isn't the range asked for is
    // the whole file on its way (the server ignores ranges) or an error: don't read it.
    const whole = response.status === 200 && offset === 0 && Number(response.headers.get("content-length") ?? Infinity) <= size;
    if (response.status !== 206 && !whole) {
      void response.body?.cancel().catch(() => undefined);
      return undefined;
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength < length) return undefined;
    chunks.push({ start: offset, bytes: new DataView(buffer) });
    return new DataView(buffer, 0, length);
  };

  try {
    const head = await read(0, 16);
    if (!head) return undefined;
    const order = head.getUint16(0);
    if (order !== 0x4949 && order !== 0x4d4d) return undefined;
    const little = order === 0x4949;
    const magic = head.getUint16(2, little);
    if (magic !== 42 && magic !== 43) return undefined;
    const big = magic === 43;
    const offsetOf = (view: DataView, at: number) => (big ? Number(view.getBigUint64(at, little)) : view.getUint32(at, little));

    // The first directory: the full-resolution image, whose GeoKeys describe the file.
    const directory = offsetOf(head, big ? 8 : 4);
    const countBytes = big ? 8 : 2;
    const entryBytes = big ? 20 : 12;
    const countView = await read(directory, countBytes);
    if (!countView) return undefined;
    const entries = big ? Number(countView.getBigUint64(0, little)) : countView.getUint16(0, little);
    if (entries < 1 || entries > 4096) return undefined;
    const table = await read(directory + countBytes, entries * entryBytes);
    if (!table) return undefined;

    for (let i = 0; i < entries; i++) {
      const at = i * entryBytes;
      if (table.getUint16(at, little) !== GEO_KEY_DIRECTORY) continue;
      // SHORT values; four of them head the list, then four for each key.
      if (table.getUint16(at + 2, little) !== 3) return undefined;
      const count = big ? Number(table.getBigUint64(at + 4, little)) : table.getUint32(at + 4, little);
      const valueAt = at + (big ? 12 : 8);
      const inline = count * 2 <= (big ? 8 : 4);
      const keys = inline ? new DataView(table.buffer, table.byteOffset + valueAt, count * 2) : await read(offsetOf(table, valueAt), count * 2);
      if (!keys || count < 4) return undefined;
      return fromGeoKeys(keys, little, Math.min(keys.getUint16(6, little), Math.floor(count / 4) - 1));
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** The projection in a GeoKey directory: its projected system, else its geographic one. */
function fromGeoKeys(keys: DataView, little: boolean, count: number): TiffProjection | undefined {
  let projected: number | undefined;
  let geographic: number | undefined;
  for (let k = 1; k <= count; k++) {
    const id = keys.getUint16(k * 8, little);
    // A value kept in another tag (location not 0) is text or numbers, not a code.
    if (keys.getUint16(k * 8 + 2, little) !== 0) continue;
    const value = keys.getUint16(k * 8 + 6, little);
    if (id === PROJECTED_TYPE) projected = value;
    else if (id === GEOGRAPHIC_TYPE) geographic = value;
  }
  if (projected !== undefined) {
    if (projected === USER_DEFINED) return { webMercator: false };
    return { epsg: projected, webMercator: WEB_MERCATOR.includes(projected) };
  }
  if (geographic !== undefined) return geographic === USER_DEFINED ? { webMercator: false } : { epsg: geographic, webMercator: false };
  return undefined;
}

const cache = new Map<string, Promise<TiffProjection | undefined>>();

/** `readTiffProjection`, read once per file for the life of the page. */
export function tiffProjectionCached(href: string): Promise<TiffProjection | undefined> {
  let hit = cache.get(href);
  if (!hit) {
    hit = readTiffProjection(href);
    cache.set(href, hit);
  }
  return hit;
}
