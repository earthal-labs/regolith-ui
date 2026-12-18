import type { AsyncBuffer, FileMetaData } from "hyparquet";
import { openParquet } from "./parquetFile";
import type { BBox } from "./types";

/** One row of a page: its plain values, and its bounds when the file has a bbox column. */
export interface ParquetPageRow {
  props: Record<string, unknown>;
  bbox?: BBox;
}

/** A large Parquet file read a page of rows at a time, over ranged requests. */
export interface ParquetPager {
  /** Rows in the file. */
  numRows: number;
  /** The plain columns a page holds (geometry and other nested columns left out), in file order. */
  columns: string[];
  /** Bytes a read of rows [rowStart, rowEnd) fetches at most: the column chunks of the row groups it touches. */
  bytesFor(rowStart: number, rowEnd: number): number;
  /** Rows [rowStart, rowEnd). */
  read(rowStart: number, rowEnd: number): Promise<ParquetPageRow[]>;
}

function plain(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  return value;
}

function toBBox(value: unknown): BBox | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const n = [v.xmin, v.ymin, v.xmax, v.ymax].map((x) => (typeof x === "bigint" ? Number(x) : x));
  return n.every((x) => typeof x === "number" && Number.isFinite(x)) ? (n as BBox) : undefined;
}

/** The pager for an open file. Exported for tests; use `openParquetPager`. */
export async function pagerFor(file: AsyncBuffer, metadata: FileMetaData): Promise<ParquetPager> {
  const [{ parquetReadObjects, parquetSchema }, { compressors }] = await Promise.all([import("hyparquet"), import("hyparquet-compressors")]);
  const geoKv = metadata.key_value_metadata?.find((kv) => kv.key === "geo")?.value;
  const geo = geoKv ? (JSON.parse(geoKv) as { primary_column?: string; columns?: Record<string, { covering?: { bbox?: { xmin?: string[] } } }> }) : undefined;
  const geometryColumns = new Set(Object.keys(geo?.columns ?? {}));
  const primary = geo?.primary_column ?? [...geometryColumns][0];
  // GeoParquet 1.1 names a per-row bounds column ("covering"); without one, a top-level struct called bbox is the usual.
  const top = parquetSchema(metadata).children;
  const bboxColumn =
    (primary && geo?.columns?.[primary]?.covering?.bbox?.xmin?.[0]) ?? top.find((c) => c.element.name === "bbox" && c.children.length)?.element.name;
  const columns = top.filter((c) => !c.children.length && !geometryColumns.has(c.element.name) && c.element.name !== bboxColumn).map((c) => c.element.name);
  const read = bboxColumn ? [...columns, bboxColumn] : columns;
  const wanted = new Set(read);
  const numRows = Number(metadata.num_rows);

  return {
    numRows,
    columns,
    bytesFor(rowStart, rowEnd) {
      let bytes = 0;
      let groupStart = 0;
      for (const group of metadata.row_groups) {
        const groupEnd = groupStart + Number(group.num_rows);
        if (groupEnd > rowStart && groupStart < rowEnd) {
          for (const chunk of group.columns) {
            if (wanted.has(chunk.meta_data?.path_in_schema[0] ?? "")) bytes += Number(chunk.meta_data?.total_compressed_size ?? 0);
          }
        }
        groupStart = groupEnd;
      }
      return bytes;
    },
    async read(rowStart, rowEnd) {
      const rows = await parquetReadObjects({ file, metadata, compressors, columns: read, rowStart, rowEnd: Math.min(rowEnd, numRows), useOffsetIndex: true });
      return rows.map((row) => {
        const props: Record<string, unknown> = {};
        for (const c of columns) {
          const value = row[c];
          props[c] = value !== null && typeof value === "object" && !(value instanceof Date) ? undefined : plain(value);
        }
        return { props, bbox: bboxColumn ? toBBox(row[bboxColumn]) : undefined };
      });
    },
  };
}

const pagers = new Map<string, Promise<ParquetPager>>();

/**
 * Open a Parquet file to read a page of rows at a time: only its footer and the byte ranges of the rows asked for are
 * fetched, never the whole file (a server that can't serve ranges is an error). Geometry is left out. Cached by URL.
 */
export function openParquetPager(url: string, requestInit?: RequestInit): Promise<ParquetPager> {
  let hit = pagers.get(url);
  if (!hit) {
    hit = openParquet(url, requestInit, { rangesOnly: true }).then(({ file, metadata }) => pagerFor(file, metadata));
    pagers.set(url, hit);
    hit.catch(() => pagers.delete(url));
  }
  return hit;
}
