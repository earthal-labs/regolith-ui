import { openParquet } from "./parquetFile";
import type { FeatureCollection, Feature, Geometry, Position } from "geojson";
import { crsConverter, isLonLatCrs } from "./crs";

export interface ReadGeoParquetOptions {
  /** Extra request options, e.g. headers for a private catalog. */
  requestInit?: RequestInit;
  /** Stop after this many rows. Default 100,000. */
  maxRows?: number;
  /**
   * Read a plain Parquet table too (no geometry column, e.g. values joined to boundaries by a key): its rows come back
   * as features without geometry. Without it, such a file is an error.
   */
  allowPlain?: boolean;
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
  const [{ parquetReadObjects }, { compressors }, { file, metadata }] = await Promise.all([
    import("hyparquet"),
    import("hyparquet-compressors"),
    openParquet(url, options.requestInit),
  ]);
  const geoKv = metadata.key_value_metadata?.find((kv) => kv.key === "geo")?.value;
  const geo = geoKv ? (JSON.parse(geoKv) as { primary_column?: string; columns?: Record<string, { crs?: unknown } | undefined> }) : undefined;
  const geometryColumn = geo?.primary_column ?? Object.keys(geo?.columns ?? {})[0];
  // The map takes longitude and latitude: project other coordinates back (an absent crs means lon/lat; null, unknown).
  const crs = geometryColumn ? geo?.columns?.[geometryColumn]?.crs : undefined;
  const toLonLat = crs && typeof crs === "object" && !isLonLatCrs(crs) ? (await crsConverter(crs as Record<string, unknown>)).inverse : undefined;
  if (!geometryColumn && !options.allowPlain) throw new Error(`${url} has no GeoParquet geometry column.`);
  const skip = new Set([...(geometryColumn ? [geometryColumn] : []), ...Object.keys(geo?.columns ?? {}), "bbox"]);

  const rows = await parquetReadObjects({
    file,
    metadata,
    compressors,
    rowEnd: Math.min(Number(metadata.num_rows), options.maxRows ?? 100_000),
  });

  const features: Feature[] = [];
  rows.forEach((row, i) => {
    const geometry = geometryColumn ? (row[geometryColumn] as Geometry | undefined) : undefined;
    if (geometryColumn && (!geometry || typeof geometry !== "object" || !("type" in geometry))) return;
    const properties: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      if (skip.has(key) || (value !== null && typeof value === "object" && !(value instanceof Date))) continue;
      properties[key] = plain(value);
    }
    const drawn = geometry && toLonLat ? mapGeometry(geometry, toLonLat) : geometry;
    features.push({ type: "Feature", id: i, geometry: drawn ?? (null as unknown as Geometry), properties });
  });
  return { type: "FeatureCollection", features };
}

/** A geometry with every position passed through `fn` (only x and y; any z is kept). */
export function mapGeometry(geometry: Geometry, fn: (xy: [number, number]) => [number, number]): Geometry {
  const at = (p: Position): Position => [...fn([p[0]!, p[1]!]), ...p.slice(2)];
  switch (geometry.type) {
    case "Point":
      return { ...geometry, coordinates: at(geometry.coordinates) };
    case "MultiPoint":
    case "LineString":
      return { ...geometry, coordinates: geometry.coordinates.map(at) };
    case "MultiLineString":
    case "Polygon":
      return { ...geometry, coordinates: geometry.coordinates.map((ring) => ring.map(at)) };
    case "MultiPolygon":
      return { ...geometry, coordinates: geometry.coordinates.map((poly) => poly.map((ring) => ring.map(at))) };
    case "GeometryCollection":
      return { ...geometry, geometries: geometry.geometries.map((g) => mapGeometry(g, fn)) };
  }
}

const cache = new Map<string, Promise<FeatureCollection>>();

/** readGeoParquet, cached by URL for the life of the page, so a layer and a table share one read. */
export function readGeoParquetCached(url: string, options: ReadGeoParquetOptions = {}): Promise<FeatureCollection> {
  const key = options.allowPlain ? `${url}#plain` : url;
  let hit = cache.get(key);
  if (!hit) {
    hit = readGeoParquet(url, options);
    cache.set(key, hit);
    hit.catch(() => cache.delete(key));
  }
  return hit;
}
