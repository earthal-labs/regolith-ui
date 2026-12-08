import type { ExpressionSpecification } from "maplibre-gl";
import type { PortolanCollection } from "./types";

/** Values from a table (Parquet or GeoParquet) joined onto vector tile features by a key, for colouring by feature state. */
export interface TableJoin {
  /** URL of the table: Parquet, with or without geometry. */
  url: string;
  /** Column in the table that identifies a feature, e.g. "GEOID". */
  key: string;
  /** Property in the tiles that holds the same identifier. Default: the same name as `key`. */
  featureKey?: string;
  /** Vector tile layer to join onto. Default every layer in the tileset. */
  sourceLayer?: string;
  /** Column with each row's time, when the table holds one row per key per time; the join follows the shared time. */
  timeColumn?: string;
  /** Value columns to read. Default the `color` column, or every column when there is no `color`. Tables can be large: name what you need. */
  columns?: string[];
  /** Colour features by a joined column. Default: a light-to-dark ramp over the first numeric value column, from its smallest to largest value. */
  color?: JoinColor;
}

export interface JoinColor {
  column: string;
  /** [value, colour] pairs, ascending. */
  stops: [number, string][];
  /** "interpolate" (default): a smooth ramp between stops. "step": classes; below the first stop takes its colour. */
  kind?: "interpolate" | "step";
  /** Colour for features with no joined value. Default a light grey. */
  noData?: string;
}

export type TableRow = Record<string, unknown>;

/** Rows grouped by time (ISO strings, sorted), or under "" when the table has no time column. */
export interface JoinedTable {
  times: string[];
  rows: Map<string, TableRow[]>;
}

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") {
    const d = new Date(typeof value === "bigint" ? Number(value) : value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

/** The columns a join needs to read, or undefined for all of them (no `columns` and no `color`). */
export function joinColumns(join: TableJoin): string[] | undefined {
  const values = join.columns ?? (join.color ? [join.color.column] : undefined);
  if (!values) return undefined;
  return [...new Set([join.key, ...(join.timeColumn ? [join.timeColumn] : []), ...values])];
}

const RAMP = ["#eff3ff", "#bdd7e7", "#6baed6", "#3182bd", "#08519c"];

/** A default colour for a join without one: a ramp over the first numeric value column, from its smallest to largest value. */
export function autoJoinColor(join: TableJoin, table: JoinedTable): JoinColor | undefined {
  const first = table.rows.values().next().value?.[0];
  if (!first) return undefined;
  const column = join.columns?.[0] ?? Object.keys(first).find((c) => c !== join.key && c !== join.timeColumn && typeof first[c] === "number");
  if (!column) return undefined;
  let lo = Infinity;
  let hi = -Infinity;
  for (const rows of table.rows.values()) {
    for (const r of rows) {
      const v = r[column];
      if (typeof v === "number" && Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
  }
  if (!Number.isFinite(lo)) return undefined;
  if (hi === lo) hi = lo + 1;
  return { column, stops: RAMP.map((c, i) => [+(lo + ((hi - lo) * i) / (RAMP.length - 1)).toPrecision(4), c]) };
}

/** Group a table's rows by its time column. */
export function groupByTime(rows: TableRow[], timeColumn?: string): JoinedTable {
  const byTime = new Map<string, TableRow[]>();
  for (const row of rows) {
    const t = timeColumn ? iso(row[timeColumn]) : "";
    if (t === null) continue;
    let list = byTime.get(t);
    if (!list) byTime.set(t, (list = []));
    list.push(row);
  }
  return { times: [...byTime.keys()].filter(Boolean).sort(), rows: byTime };
}

/** A MapLibre colour expression over a joined feature-state value, with a no-data colour. */
export function joinColorExpression(color: JoinColor): ExpressionSpecification {
  const value: ExpressionSpecification = ["to-number", ["feature-state", color.column]];
  const stops = color.stops.flat();
  const ramp: ExpressionSpecification =
    color.kind === "step"
      ? (["step", value, color.stops[0]?.[1] ?? "#888", ...color.stops.slice(1).flat()] as ExpressionSpecification)
      : (["interpolate", ["linear"], value, ...stops] as ExpressionSpecification);
  return ["case", ["==", ["typeof", ["feature-state", color.column]], "number"], ramp, color.noData ?? "#d9dde3"];
}

function plain(value: unknown): unknown {
  return typeof value === "bigint" ? Number(value) : value;
}

/** Read a Parquet table in the browser: only the named columns are fetched (Parquet is columnar), or all of them. */
export async function readTable(url: string, columns?: string[], requestInit?: RequestInit): Promise<TableRow[]> {
  const [{ asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects }, { compressors }] = await Promise.all([
    import("hyparquet"),
    import("hyparquet-compressors"),
  ]);
  const file = await asyncBufferFromUrl({ url, requestInit });
  const metadata = await parquetMetadataAsync(file);
  const rows = await parquetReadObjects({ file, metadata, compressors, columns });
  return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, plain(v)])));
}

const cache = new Map<string, Promise<JoinedTable>>();

/** Read and group a join's table, cached by URL and columns for the life of the page. */
export function loadJoinTable(join: TableJoin, requestInit?: RequestInit): Promise<JoinedTable> {
  const columns = joinColumns(join);
  const id = `${join.url}\n${columns?.join(",") ?? "*"}`;
  let hit = cache.get(id);
  if (!hit) {
    hit = readTable(join.url, columns, requestInit).then((rows) => groupByTime(rows, join.timeColumn));
    cache.set(id, hit);
    hit.catch(() => cache.delete(id));
  }
  return hit;
}

/** The `regolith:join` collection field, as written in a catalog. */
export interface CatalogJoinSpec {
  /** Key of the table asset on this collection (Parquet; geometry not needed). */
  asset: string;
  /** Id of the collection whose vector tiles get coloured. Default this collection (then it needs a PMTiles asset). */
  collection?: string;
  /** Key column in the table, also the tile property unless `featureKey` says otherwise. */
  on: string;
  featureKey?: string;
  sourceLayer?: string;
  /** Time column in the table, when it holds one row per key per time. */
  timeColumn?: string;
  columns?: string[];
  color?: JoinColor;
}

/**
 * A join declared in the catalog with the collection field `regolith:join` (an object, or a list whose first entry is
 * used), for example on a forecast-run collection whose table colours a boundary collection's tiles:
 * `{ "asset": "values", "collection": "boundaries/counties", "on": "GEOID", "timeColumn": "time",
 *    "color": { "column": "temp", "stops": [[0, "#2c7bb6"], [30, "#d7191c"]] } }`.
 * Returns the join and the id of the collection to draw tiles from, or undefined when there is no usable join.
 */
export function joinFromCollection(collection: PortolanCollection): { join: TableJoin; tilesFrom: string } | undefined {
  const raw = collection.raw["regolith:join"];
  const spec = (Array.isArray(raw) ? raw[0] : raw) as Partial<CatalogJoinSpec> | undefined;
  if (!spec || typeof spec !== "object" || typeof spec.on !== "string" || typeof spec.asset !== "string") return undefined;
  const asset = collection.assets.find((a) => a.key === spec.asset);
  if (!asset) return undefined;
  const join: TableJoin = {
    url: asset.href,
    key: spec.on,
    featureKey: spec.featureKey,
    sourceLayer: spec.sourceLayer,
    timeColumn: spec.timeColumn,
    columns: spec.columns,
    color: spec.color,
  };
  return { join, tilesFrom: typeof spec.collection === "string" ? spec.collection : collection.id };
}
