import type { FileMetaData } from "hyparquet";
import type { BBox } from "./types";

/** What a Parquet file's footer says about its table. */
export interface ParquetLayout {
  /** Rows in the file. */
  numRows: number;
  /** The plain columns (geometry, bounds and other nested columns left out), in file order. */
  columns: string[];
  /** The column holding each row's bounds, when the file has one. */
  bboxColumn: string | undefined;
  /** Compressed bytes of each top-level column across the whole file. */
  columnBytes: Map<string, number>;
  /** The rows [start, end) of each row group. */
  groups: [start: number, end: number][];
}

interface GeoMetadata {
  primary_column?: string;
  columns?: Record<string, { covering?: { bbox?: { xmin?: string[] } } }>;
}

/** Reads a footer's table layout. Needs no decoder, so the page and its worker work it out the same way. */
export function parquetLayout(metadata: FileMetaData): ParquetLayout {
  const geoKv = metadata.key_value_metadata?.find((kv) => kv.key === "geo")?.value;
  const geo = geoKv ? (JSON.parse(geoKv) as GeoMetadata) : undefined;
  const geometryColumns = new Set(Object.keys(geo?.columns ?? {}));
  const primary = geo?.primary_column ?? [...geometryColumns][0];

  // The schema is a flat list, depth first: walk the root's children and skip what sits under each.
  const top: { name: string; nested: boolean }[] = [];
  const skip = (i: number): number => {
    let next = i + 1;
    for (let c = metadata.schema[i]?.num_children ?? 0; c > 0; c--) next = skip(next);
    return next;
  };
  for (let i = 1; i < metadata.schema.length; i = skip(i)) {
    const element = metadata.schema[i]!;
    top.push({ name: element.name, nested: (element.num_children ?? 0) > 0 });
  }

  // GeoParquet 1.1 names a per-row bounds column ("covering"); without one, a top-level struct called bbox is the usual.
  const bboxColumn = (primary && geo?.columns?.[primary]?.covering?.bbox?.xmin?.[0]) ?? top.find((c) => c.name === "bbox" && c.nested)?.name;
  const columns = top.filter((c) => !c.nested && !geometryColumns.has(c.name) && c.name !== bboxColumn).map((c) => c.name);

  const columnBytes = new Map<string, number>();
  const groups: [number, number][] = [];
  let start = 0;
  for (const group of metadata.row_groups) {
    const end = start + Number(group.num_rows);
    groups.push([start, end]);
    start = end;
    for (const chunk of group.columns) {
      const name = chunk.meta_data?.path_in_schema[0];
      if (name !== undefined) columnBytes.set(name, (columnBytes.get(name) ?? 0) + Number(chunk.meta_data?.total_compressed_size ?? 0));
    }
  }
  return { numRows: Number(metadata.num_rows), columns, bboxColumn, columnBytes, groups };
}

/** A cell's value as the table shows it: whole numbers too large for a float as numbers, dates as text, nothing nested. */
export function plainValue(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  return value !== null && typeof value === "object" ? undefined : value;
}

/** A row's bounds from its bbox struct. */
export function toBBox(value: unknown): BBox | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const n = [v.xmin, v.ymin, v.xmax, v.ymax].map((x) => (typeof x === "bigint" ? Number(x) : x));
  return n.every((x) => typeof x === "number" && Number.isFinite(x)) ? (n as BBox) : undefined;
}
