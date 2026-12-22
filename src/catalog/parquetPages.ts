import type { AsyncBuffer, ColumnData, FileMetaData, SchemaElement } from "hyparquet";
import { openParquet } from "./parquetFile";
import { breathe, couldHold, rankValues, searchText, type ColumnRanks, type SearchKind } from "./tableOrder";
import type { BBox } from "./types";

/** One row of a page: its plain values, and its bounds when the file has a bbox column. */
export interface ParquetPageRow {
  props: Record<string, unknown>;
  bbox?: BBox;
}

/** How far a search, a sort or a read of scattered rows may go, and how to follow or stop it. */
export interface ParquetQueryOptions {
  /** Most bytes the read may fetch. Past it, it rejects with a `ParquetTooLargeError` before fetching anything. */
  maxBytes?: number;
  /** Stops the read between requests; it then rejects with the signal's reason. */
  signal?: AbortSignal;
  /** Called as the parts of the file arrive: bytes so far, and the most the read fetches. */
  onProgress?: (read: number, total: number) => void;
}

/** A search, a sort or a read that would fetch more than its `maxBytes`. Nothing was fetched. */
export class ParquetTooLargeError extends Error {
  /** The bytes it would have fetched. */
  readonly bytes: number;
  constructor(bytes: number) {
    super(`The read would fetch ${Math.ceil(bytes / 1e6)} MB, which is over its limit.`);
    this.name = "ParquetTooLargeError";
    this.bytes = bytes;
  }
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
  /**
   * The rows where one of `columns` contains `text` (case ignored), as row numbers in file order. Reads those columns
   * of the whole file, a part at a time, and never holds its rows; a column that can't hold the text (a number column,
   * for a name) isn't read.
   */
  search(text: string, columns: string[], options?: ParquetQueryOptions): Promise<Uint32Array>;
  /** Where each row falls when `column` is sorted: reads that one column. Pass the result to `orderRows`. */
  rank(column: string, options?: ParquetQueryOptions): Promise<ColumnRanks>;
  /**
   * The rows with these numbers, in the order given: reads the row groups that hold them. Rows in `also` (the pages
   * likely to be asked for next) are read and kept when they sit in a row group being read anyway.
   */
  readRows(rows: ArrayLike<number>, options?: ParquetQueryOptions & { also?: ArrayLike<number> }): Promise<ParquetPageRow[]>;
}

function plain(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return value;
}

function toBBox(value: unknown): BBox | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const n = [v.xmin, v.ymin, v.xmax, v.ymax].map((x) => (typeof x === "bigint" ? Number(x) : x));
  return n.every((x) => typeof x === "number" && Number.isFinite(x)) ? (n as BBox) : undefined;
}

/** What a search can expect of a column's values, from its Parquet type. Anything unsure is text, which is always read. */
function kindOf(element: SchemaElement): SearchKind {
  const logical = element.logical_type?.type;
  const converted = element.converted_type;
  if (element.type === "BOOLEAN") return "boolean";
  if (element.type === "INT96" || logical === "DATE" || logical === "TIMESTAMP" || (converted && /^(DATE|TIMESTAMP_)/.test(converted))) return "time";
  if (logical === "DECIMAL" || converted === "DECIMAL") return "number";
  const number = element.type === "INT32" || element.type === "INT64" || element.type === "FLOAT" || element.type === "DOUBLE";
  return number && (!logical || logical === "INTEGER") && (!converted || /^U?INT_/.test(converted)) ? "number" : "text";
}

// Parts of files read by a search or a sort, kept for a while: one more letter in the search box, or the next page of
// a sorted table, reads the same parts again. Shared by every open file, oldest out first.
const KEEP_BYTES = 64_000_000;
const kept = new Map<string, ArrayBuffer>();
let keptBytes = 0;
let opened = 0;

function keep(key: string, buffer: ArrayBuffer) {
  if (buffer.byteLength > KEEP_BYTES / 2) return;
  kept.set(key, buffer);
  keptBytes += buffer.byteLength;
  for (const [oldest, old] of kept) {
    if (keptBytes <= KEEP_BYTES) break;
    kept.delete(oldest);
    keptBytes -= old.byteLength;
  }
}

/** Fetches bytes [start, end) of a file, and gives up when `signal` says so. */
type FetchPart = (start: number, end: number, signal?: AbortSignal) => Promise<ArrayBuffer>;

/** The file, with its reads kept, counted for `onProgress` and stopped by `signal`. */
function followed(file: AsyncBuffer, fetchPart: FetchPart | undefined, id: number, total: number, { signal, onProgress }: ParquetQueryOptions): AsyncBuffer {
  let read = 0;
  const part = async (start: number, end: number) => {
    signal?.throwIfAborted();
    const key = `${id}:${start}:${end}`;
    let buffer = kept.get(key);
    if (buffer) {
      // Used again: move it to the fresh end.
      kept.delete(key);
      kept.set(key, buffer);
    } else {
      // Say that a read is under way before its first part is back.
      onProgress?.(Math.min(read, total), total);
      buffer = fetchPart ? await fetchPart(start, end, signal) : await file.slice(start, end);
      keep(key, buffer);
    }
    // Give the page its turn before this part is decoded: parts that were kept come back at once, and a run of them
    // would otherwise decode back to back and freeze it.
    await breathe(signal);
    read += buffer.byteLength;
    onProgress?.(Math.min(read, total), total);
    return buffer;
  };
  return {
    byteLength: file.byteLength,
    slice(start, end = file.byteLength) {
      const asked = part(start, end);
      // The reader asks for every part of a read at once and may never look at the rest after one fails or is
      // stopped: those must not surface as unhandled errors.
      asked.catch(() => {});
      return asked;
    },
  };
}

/** Runs `work` on each item, `width` at a time. */
async function each<T>(items: T[], width: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lane = async () => {
    while (next < items.length) await work(items[next++]!);
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, lane));
}

// The most a single read decodes at once (uncompressed bytes): a row group of a million rows never has every column
// in memory together.
const BATCH_BYTES = 32_000_000;
// Rows read ahead for the pages to come, at most.
const ALSO_ROWS = 1000;
// Rows kept once read, so going back a page costs nothing.
const KEEP_ROWS = 5000;

/**
 * The pager for an open file. Exported for tests; use `openParquetPager`. With `fetchPart`, a search or a sort that is
 * stopped also drops the requests it has under way. `batchBytes` is the most it decodes at once.
 */
export async function pagerFor(
  file: AsyncBuffer,
  metadata: FileMetaData,
  { fetchPart, batchBytes = BATCH_BYTES }: { fetchPart?: FetchPart; batchBytes?: number } = {},
): Promise<ParquetPager> {
  const [{ parquetRead, parquetReadObjects, parquetSchema }, { compressors }] = await Promise.all([import("hyparquet"), import("hyparquet-compressors")]);
  const geoKv = metadata.key_value_metadata?.find((kv) => kv.key === "geo")?.value;
  const geo = geoKv ? (JSON.parse(geoKv) as { primary_column?: string; columns?: Record<string, { covering?: { bbox?: { xmin?: string[] } } }> }) : undefined;
  const geometryColumns = new Set(Object.keys(geo?.columns ?? {}));
  const primary = geo?.primary_column ?? [...geometryColumns][0];
  // GeoParquet 1.1 names a per-row bounds column ("covering"); without one, a top-level struct called bbox is the usual.
  const top = parquetSchema(metadata).children;
  const bboxColumn =
    (primary && geo?.columns?.[primary]?.covering?.bbox?.xmin?.[0]) ?? top.find((c) => c.element.name === "bbox" && c.children.length)?.element.name;
  const leaves = top.filter((c) => !c.children.length && !geometryColumns.has(c.element.name) && c.element.name !== bboxColumn);
  const columns = leaves.map((c) => c.element.name);
  const kinds = new Map(leaves.map((c) => [c.element.name, kindOf(c.element)]));
  const read = bboxColumn ? [...columns, bboxColumn] : columns;
  const numRows = Number(metadata.num_rows);
  const id = ++opened;

  // Each row group's first row (and the file's end), and what each of its columns weighs: [compressed, uncompressed].
  const starts = [0];
  const sizes = metadata.row_groups.map((group) => {
    starts.push(starts.at(-1)! + Number(group.num_rows));
    const by = new Map<string, [number, number]>();
    for (const chunk of group.columns) {
      const name = chunk.meta_data?.path_in_schema[0] ?? "";
      const size = by.get(name) ?? [0, 0];
      size[0] += Number(chunk.meta_data?.total_compressed_size ?? 0);
      size[1] += Number(chunk.meta_data?.total_uncompressed_size ?? 0);
      by.set(name, size);
    }
    return by;
  });
  const groupCount = sizes.length;
  const weigh = (group: number, names: string[], which: 0 | 1 = 0) => names.reduce((sum, name) => sum + (sizes[group]!.get(name)?.[which] ?? 0), 0);
  const groupOf = (row: number) => {
    let lo = 0;
    let hi = groupCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (row < starts[mid + 1]!) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };

  /** A row group's columns in lots small enough to decode together. */
  const lots = (group: number, names: string[]) => {
    const out: string[][] = [];
    let bytes = 0;
    for (const name of names) {
      const size = weigh(group, [name], 1);
      if (!out.length || bytes + size > batchBytes) {
        out.push([]);
        bytes = 0;
      }
      out.at(-1)!.push(name);
      bytes += size;
    }
    return out;
  };

  /** The whole file as runs of row groups to read together, each with its columns in lots. */
  const spans = (names: string[]) => {
    const out: { rowStart: number; rowEnd: number; bytes: number; lots: string[][] }[] = [];
    for (let group = 0; group < groupCount; group++) {
      const bytes = weigh(group, names, 1);
      const last = out.at(-1);
      if (last && last.bytes + bytes <= batchBytes) {
        last.rowEnd = starts[group + 1]!;
        last.bytes += bytes;
      } else {
        out.push({ rowStart: starts[group]!, rowEnd: starts[group + 1]!, bytes, lots: bytes <= batchBytes ? [names] : lots(group, names) });
      }
    }
    return out;
  };

  const check = (bytes: number, { maxBytes }: ParquetQueryOptions) => {
    if (maxBytes !== undefined && bytes > maxBytes) throw new ParquetTooLargeError(bytes);
  };
  /** Decodes `names` over rows [rowStart, rowEnd), a column chunk at a time: no rows are built. */
  const load = (source: AsyncBuffer, names: string[], rowStart: number, rowEnd: number, onChunk: (chunk: ColumnData) => void) =>
    parquetRead({ file: source, metadata, compressors, columns: names, rowStart, rowEnd, useOffsetIndex: true, onChunk });

  const toRow = (raw: Record<string, unknown>): ParquetPageRow => {
    const props: Record<string, unknown> = {};
    for (const c of columns) {
      const value = raw[c];
      props[c] = value !== null && typeof value === "object" && !(value instanceof Date) ? undefined : plain(value);
    }
    return { props, bbox: bboxColumn ? toBBox(raw[bboxColumn]) : undefined };
  };

  let searched: { key: string; rows: Uint32Array } | undefined;
  const ranked = new Map<string, ColumnRanks>();
  const rowsKept = new Map<number, ParquetPageRow>();

  return {
    numRows,
    columns,
    bytesFor(rowStart, rowEnd) {
      let bytes = 0;
      for (let group = 0; group < groupCount; group++) {
        if (starts[group + 1]! > rowStart && starts[group]! < rowEnd) bytes += weigh(group, read);
      }
      return bytes;
    },
    async read(rowStart, rowEnd) {
      const end = Math.min(rowEnd, numRows);
      const have: ParquetPageRow[] = [];
      for (let row = rowStart; row < end && rowsKept.has(row); row++) have.push(rowsKept.get(row)!);
      if (have.length === end - rowStart) return have;
      const rows = (await parquetReadObjects({ file, metadata, compressors, columns: read, rowStart, rowEnd: end, useOffsetIndex: true })).map(toRow);
      if (rowsKept.size + rows.length > KEEP_ROWS) rowsKept.clear();
      rows.forEach((row, i) => rowsKept.set(rowStart + i, row));
      return rows;
    },

    async search(text, names, options = {}) {
      const query = text.trim().toLowerCase();
      const wanted = names.filter((name) => {
        const kind = kinds.get(name);
        return kind !== undefined && couldHold(kind, query);
      });
      const key = [query, ...wanted].join("\n");
      if (searched?.key === key) return searched.rows;
      if (!wanted.length) return new Uint32Array(0);
      const plan = spans(wanted);
      let total = 0;
      for (let group = 0; group < groupCount; group++) total += weigh(group, wanted);
      check(total, options);
      const source = followed(file, fetchPart, id, total, options);

      const found: { rowStart: number; rows: Uint32Array }[] = [];
      let count = 0;
      // From the end of the file back to its start: the first page of matches comes from the start, so those parts
      // are the last read and still kept when the page asks for its rows.
      for (const span of plan.reverse()) {
        const size = span.rowEnd - span.rowStart;
        const hit = new Uint8Array(size);
        for (const lot of span.lots) {
          await load(source, lot, span.rowStart, span.rowEnd, ({ columnData, rowStart }) => {
            // Values repeat in runs (a county, a land use): test each run once.
            let last: unknown;
            let lastHit = false;
            for (let i = 0; i < columnData.length; i++) {
              const at = rowStart + i - span.rowStart;
              if (at < 0 || at >= size || hit[at]) continue;
              const value: unknown = columnData[i];
              if (value !== last) {
                last = value;
                lastHit = value !== null && value !== undefined && searchText(value).includes(query);
              }
              if (lastHit) hit[at] = 1;
            }
          });
        }
        let n = 0;
        for (let i = 0; i < size; i++) n += hit[i]!;
        const rows = new Uint32Array(n);
        for (let i = 0, k = 0; i < size; i++) if (hit[i]) rows[k++] = span.rowStart + i;
        found.push({ rowStart: span.rowStart, rows });
        count += n;
      }
      const rows = new Uint32Array(count);
      let at = 0;
      for (const part of found.sort((a, b) => a.rowStart - b.rowStart)) {
        rows.set(part.rows, at);
        at += part.rows.length;
      }
      searched = { key, rows };
      return rows;
    },

    async rank(column, options = {}) {
      const hit = ranked.get(column);
      if (hit) return hit;
      // Rows without a value stay holes, so a column of numbers stays a compact array of numbers.
      const values: unknown[] = new Array(numRows);
      if (kinds.has(column)) {
        let total = 0;
        for (let group = 0; group < groupCount; group++) total += weigh(group, [column]);
        check(total, options);
        const source = followed(file, fetchPart, id, total, options);
        for (const span of spans([column])) {
          await load(source, [column], span.rowStart, span.rowEnd, ({ columnData, rowStart }) => {
            for (let i = 0; i < columnData.length; i++) {
              const value: unknown = columnData[i];
              if (value === null || value === undefined || rowStart + i >= numRows) continue;
              values[rowStart + i] = typeof value === "object" && !(value instanceof Date) ? undefined : plain(value);
            }
          });
        }
      }
      const ranks = await rankValues(values, options.signal);
      ranked.set(column, ranks);
      // The last two sorted columns: switching back and forth between them reads nothing.
      if (ranked.size > 2) ranked.delete(ranked.keys().next().value!);
      return ranks;
    },

    async readRows(rows, options = {}) {
      const wanted = Array.from(rows);
      const have = new Map<number, ParquetPageRow>();
      const byGroup = new Map<number, Set<number>>();
      for (const row of wanted) {
        const hit = rowsKept.get(row);
        if (hit) have.set(row, hit);
        else if (row >= 0 && row < numRows) {
          const group = groupOf(row);
          byGroup.set(group, (byGroup.get(group) ?? new Set()).add(row));
        }
      }
      if (byGroup.size) {
        let total = 0;
        for (const group of byGroup.keys()) total += weigh(group, read);
        check(total, options);
        // The pages to come ride along where they cost nothing more: in a row group that is read anyway.
        let extra = 0;
        for (const row of Array.from(options.also ?? [])) {
          if (extra >= ALSO_ROWS) break;
          const list = byGroup.get(groupOf(row));
          if (!list || list.has(row) || rowsKept.has(row)) continue;
          list.add(row);
          extra++;
        }
        const source = followed(file, fetchPart, id, total, options);
        const raw = new Map<number, Record<string, unknown>>();
        await each([...byGroup], 4, async ([group, set]) => {
          const list = [...set].sort((a, b) => a - b);
          for (const row of list) raw.set(row, {});
          for (const lot of lots(group, read)) {
            await load(source, lot, list[0]!, list.at(-1)! + 1, ({ columnName, columnData, rowStart }) => {
              for (const row of list) {
                const i = row - rowStart;
                if (i >= 0 && i < columnData.length) raw.get(row)![columnName] = columnData[i];
              }
            });
          }
        });
        if (rowsKept.size + raw.size > KEEP_ROWS) rowsKept.clear();
        for (const [row, values] of raw) {
          const done = toRow(values);
          rowsKept.set(row, done);
          have.set(row, done);
        }
      }
      return wanted.map((row) => have.get(row) ?? { props: {} });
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
    hit = openParquet(url, requestInit, { rangesOnly: true }).then(({ file, metadata }) =>
      pagerFor(file, metadata, {
        async fetchPart(start, end, signal) {
          const headers = new Headers(requestInit?.headers);
          headers.set("Range", `bytes=${start}-${end - 1}`);
          const response = await fetch(url, { ...requestInit, headers, signal });
          if (response.status !== 206) throw new Error(`fetch failed ${response.status}`);
          return response.arrayBuffer();
        },
      }),
    );
    pagers.set(url, hit);
    hit.catch(() => pagers.delete(url));
  }
  return hit;
}
