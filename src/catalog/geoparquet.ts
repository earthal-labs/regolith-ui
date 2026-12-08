import type { FeatureCollection, Feature, Geometry } from "geojson";

export interface ReadGeoParquetOptions {
  /** Extra request options, e.g. headers for a private catalog. */
  requestInit?: RequestInit;
  /** Stop after this many rows. Default 100,000. */
  maxRows?: number;
}

function plain(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  return value;
}

/**
 * Read a (small) GeoParquet file in the browser into GeoJSON.
 * The whole file is read, so keep this for files of a few MB; large data should ship PMTiles.
 */
export async function readGeoParquet(url: string, options: ReadGeoParquetOptions = {}): Promise<FeatureCollection> {
  // Loaded on first use, so apps that never read GeoParquet don't ship the decoders.
  const [{ asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects }, { compressors }] = await Promise.all([
    import("hyparquet"),
    import("hyparquet-compressors"),
  ]);
  const file = await asyncBufferFromUrl({ url, requestInit: options.requestInit });
  const metadata = await parquetMetadataAsync(file);
  const geoKv = metadata.key_value_metadata?.find((kv) => kv.key === "geo")?.value;
  const geo = geoKv ? (JSON.parse(geoKv) as { primary_column?: string; columns?: Record<string, unknown> }) : undefined;
  const geometryColumn = geo?.primary_column ?? Object.keys(geo?.columns ?? {})[0];
  if (!geometryColumn) throw new Error(`${url} has no GeoParquet geometry column.`);
  const skip = new Set([geometryColumn, ...Object.keys(geo?.columns ?? {}), "bbox"]);

  const rows = await parquetReadObjects({
    file,
    metadata,
    compressors,
    rowEnd: Math.min(Number(metadata.num_rows), options.maxRows ?? 100_000),
  });

  const features: Feature[] = [];
  rows.forEach((row, i) => {
    const geometry = row[geometryColumn] as Geometry | undefined;
    if (!geometry || typeof geometry !== "object" || !("type" in geometry)) return;
    const properties: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      if (skip.has(key) || (value !== null && typeof value === "object" && !(value instanceof Date))) continue;
      properties[key] = plain(value);
    }
    features.push({ type: "Feature", id: i, geometry, properties });
  });
  return { type: "FeatureCollection", features };
}

const cache = new Map<string, Promise<FeatureCollection>>();

/** readGeoParquet, cached by URL for the life of the page, so a layer and a table share one read. */
export function readGeoParquetCached(url: string, options: ReadGeoParquetOptions = {}): Promise<FeatureCollection> {
  let hit = cache.get(url);
  if (!hit) {
    hit = readGeoParquet(url, options);
    cache.set(url, hit);
    hit.catch(() => cache.delete(url));
  }
  return hit;
}
