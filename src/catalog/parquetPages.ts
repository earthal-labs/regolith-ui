import type { AsyncBuffer, FileMetaData } from "hyparquet";
import { openParquet } from "./parquetFile";
import { parquetLayout, plainValue, toBBox } from "./parquetTable";
import { QUERY_LIMITS, queryColumns, type ParquetQuery, type ParquetQueryOptions, type ParquetQueryPage } from "./parquetValues";
import { openParquetValues } from "./parquetValuesClient";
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
  /** Whether the file keeps each row's bounds, so `bounds` can answer. */
  hasBounds: boolean;
  /** Bytes a read of rows [rowStart, rowEnd) fetches at most: the column chunks of the row groups it touches. */
  bytesFor(rowStart: number, rowEnd: number): number;
  /** Rows [rowStart, rowEnd). */
  read(rowStart: number, rowEnd: number): Promise<ParquetPageRow[]>;
  /**
   * Bytes a query reads the first time: the columns it shows, sorts by and filters on, whole and without geometry.
   * Infinity for a table with more rows or values than a browser should hold (`QUERY_LIMITS`).
   */
  queryBytes(query: ParquetQuery): number;
  /**
   * Rows [rowStart, rowEnd) of the rows a search and filter keep, in the query's order. The first query reads its
   * columns whole (`queryBytes`); later ones answer from memory. Runs in a background worker where one can start.
   */
  query(query: ParquetQuery, rowStart: number, rowEnd: number, options?: ParquetQueryOptions): Promise<ParquetQueryPage>;
  /** The bounds of one row, for a row a query returned. */
  bounds(row: number): Promise<BBox | undefined>;
}

/** The pager for an open file. Exported for tests; use `openParquetPager`. */
export async function pagerFor(file: AsyncBuffer, metadata: FileMetaData, url = "", requestInit?: RequestInit): Promise<ParquetPager> {
  const [{ parquetReadObjects }, { compressors }] = await Promise.all([import("hyparquet"), import("hyparquet-compressors")]);
  const { numRows, columns, bboxColumn, columnBytes, groups } = parquetLayout(metadata);
  const read = bboxColumn ? [...columns, bboxColumn] : columns;
  const wanted = new Set(read);
  const values = openParquetValues({ url, byteLength: file.byteLength, metadata, requestInit });

  return {
    numRows,
    columns,
    hasBounds: !!bboxColumn,
    bytesFor(rowStart, rowEnd) {
      let bytes = 0;
      metadata.row_groups.forEach((group, i) => {
        const [groupStart, groupEnd] = groups[i]!;
        if (groupEnd <= rowStart || groupStart >= rowEnd) return;
        for (const chunk of group.columns) {
          if (wanted.has(chunk.meta_data?.path_in_schema[0] ?? "")) bytes += Number(chunk.meta_data?.total_compressed_size ?? 0);
        }
      });
      return bytes;
    },
    async read(rowStart, rowEnd) {
      const rows = await parquetReadObjects({ file, metadata, compressors, columns: read, rowStart, rowEnd: Math.min(rowEnd, numRows), useOffsetIndex: true });
      return rows.map((row) => {
        const props: Record<string, unknown> = {};
        for (const c of columns) props[c] = plainValue(row[c]);
        return { props, bbox: bboxColumn ? toBBox(row[bboxColumn]) : undefined };
      });
    },
    queryBytes(query) {
      const needed = queryColumns(query).filter((name) => columns.includes(name));
      if (!url || numRows > QUERY_LIMITS.rows || numRows * needed.length > QUERY_LIMITS.values) return Infinity;
      return needed.reduce((sum, name) => sum + (columnBytes.get(name) ?? 0), 0);
    },
    query: (query, rowStart, rowEnd, options) => values.query(query, rowStart, rowEnd, options),
    bounds: (row) => values.bounds(row),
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
    hit = openParquet(url, requestInit, { rangesOnly: true }).then(({ file, metadata }) => pagerFor(file, metadata, url, requestInit));
    pagers.set(url, hit);
    hit.catch(() => pagers.delete(url));
  }
  return hit;
}
