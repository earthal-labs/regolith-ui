import type { AsyncBuffer, ColumnData, FileMetaData } from "hyparquet";
import { evaluateFilter } from "./filter";
import { parquetLayout, plainValue, toBBox } from "./parquetTable";
import type { BBox } from "./types";

/** What to show of a large table: which rows, and in what order. */
export interface ParquetQuery {
  /** The columns shown. A search looks in these. */
  columns: string[];
  /** Text to find in any shown column, whatever its case. */
  search?: string;
  /** Order by one column: 1 ascending, -1 descending. Blank values come last either way. */
  sort?: { column: string; dir: 1 | -1 } | null;
  /** The map's filter for the collection (the expression `conditionsToFilter` builds). */
  filter?: unknown;
}

/** One row of a query's page. */
export interface ParquetQueryRow {
  /** The row's place in the file, from 0. */
  row: number;
  /** Its values in the query's columns. */
  props: Record<string, unknown>;
}

/** A page of the rows a query matched. */
export interface ParquetQueryPage {
  /** Rows that matched. */
  total: number;
  /** The rows asked for, in order. */
  rows: ParquetQueryRow[];
}

/** Options for one query. */
export interface ParquetQueryOptions {
  /** Stops the read in progress; the query then rejects with an `AbortError`. */
  signal?: AbortSignal;
  /** Called as the columns arrive, with the bytes read so far and the bytes to read. */
  onProgress?: (read: number, total: number) => void;
}

/** A file to open again without another request: its address, size and footer. */
export interface ParquetSource {
  url: string;
  byteLength: number;
  metadata: FileMetaData;
  requestInit?: RequestInit;
}

/**
 * The most a browser is asked to hold for searching and sorting: a file's compressed size says little about its size
 * in memory (a column of one repeated value is a few bytes on disk and a number per row once read).
 */
export const QUERY_LIMITS = { rows: 2_000_000, values: 16_000_000 };

/** Searches and sorts a large table from its values, read whole and without geometry. */
export interface ParquetValues {
  query(query: ParquetQuery, rowStart: number, rowEnd: number, options?: ParquetQueryOptions): Promise<ParquetQueryPage>;
  /** The bounds of one row, read on its own. */
  bounds(row: number): Promise<BBox | undefined>;
}

/** The columns a filter expression reads. */
function filterColumns(expr: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(expr)) {
    if (expr[0] === "get" && typeof expr[1] === "string") into.add(expr[1]);
    else for (const part of expr) filterColumns(part, into);
  }
  return into;
}

/** The columns a query needs in memory: the ones shown, the one sorted by, and the ones the filter reads. */
export function queryColumns(query: ParquetQuery): string[] {
  return [...new Set([...query.columns, ...(query.sort ? [query.sort.column] : []), ...filterColumns(query.filter)])];
}

/** One value per row: a typed array for numbers without blanks, a plain array for everything else. */
type Column = ArrayLike<unknown>;
type TypedArray = Exclude<ColumnData["columnData"], unknown[]>;

function isTyped(data: unknown): data is TypedArray {
  return ArrayBuffer.isView(data);
}

/** Joins the pieces a column was read in. */
function flatten(chunks: ColumnData[], numRows: number): Column {
  const first = chunks[0]?.columnData;
  if (isTyped(first) && chunks.every((c) => c.columnData.constructor === first.constructor)) {
    // 64-bit whole numbers arrive as BigInts: kept as floats, like every other number the table shows.
    if (typeof first[0] === "bigint") {
      const out = new Float64Array(numRows);
      for (const c of chunks) {
        const data = c.columnData as BigInt64Array;
        for (let i = 0; i < data.length; i++) out[c.rowStart + i] = Number(data[i]);
      }
      return out;
    }
    const out = new (first.constructor as Float64ArrayConstructor)(numRows);
    for (const c of chunks) out.set(c.columnData as Float64Array, c.rowStart);
    return out;
  }
  const out = new Array<unknown>(numRows);
  for (const c of chunks) {
    const data = c.columnData;
    for (let i = 0; i < data.length; i++) out[c.rowStart + i] = plainValue(data[i]);
  }
  return out;
}

/** Whether a column of numbers can hold the text at all: looking through a million numbers for "park" is wasted work. */
function numbersCanHold(text: string): boolean {
  return /^[-+.\de]+$/.test(text) || "nan".includes(text) || "-infinity".includes(text);
}

const blank = (value: unknown) => value === null || value === undefined;

/**
 * A number per row to sort by, NaN for a blank: the value itself for a column of numbers, and for text its place among
 * the column's distinct values in the reader's own alphabet (so a million rows of a few names sort in a moment).
 */
function sortKeys(column: Column, numRows: number): ArrayLike<number> {
  if (isTyped(column)) return column as ArrayLike<number>;
  const keys = new Float64Array(numRows);
  let numbers = true;
  for (let i = 0; i < numRows && numbers; i++) {
    const value = column[i];
    if (blank(value)) keys[i] = NaN;
    else if (typeof value === "number") keys[i] = value;
    else numbers = false;
  }
  if (numbers) return keys;
  const distinct = new Set<string>();
  for (let i = 0; i < numRows; i++) if (!blank(column[i])) distinct.add(String(column[i]));
  const rank = new Map([...distinct].sort((a, b) => a.localeCompare(b)).map((text, i) => [text, i]));
  for (let i = 0; i < numRows; i++) keys[i] = blank(column[i]) ? NaN : rank.get(String(column[i]))!;
  return keys;
}

/**
 * Opens a large table for searching and sorting. The first query reads the columns it needs whole, a few row groups at
 * a time and never the geometry; later ones answer from memory. Runs in a worker or on the page (`openParquetValues`).
 */
export function parquetValues({ url, byteLength, metadata, requestInit }: ParquetSource): ParquetValues {
  const layout = parquetLayout(metadata);
  const { numRows } = layout;
  const columns = new Map<string, Column>();

  // The read in progress. Its requests are counted as they arrive and stop when it is cancelled.
  let reading: { controller: AbortController; read: number; report: () => void } | null = null;
  const metered: typeof fetch = async (input, init) => {
    const op = reading;
    if (!op) return fetch(input, init);
    const response = await fetch(input, { ...init, signal: op.controller.signal });
    if (response.status !== 206 || !response.body) return response;
    const reader = response.body.getReader();
    const parts: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      length += value.byteLength;
      op.read += value.byteLength;
      op.report();
    }
    const body = new Uint8Array(length);
    let at = 0;
    for (const part of parts) {
      body.set(part, at);
      at += part.byteLength;
    }
    return new Response(body, { status: 206, headers: response.headers });
  };

  let buffer: Promise<AsyncBuffer> | null = null;
  const open = () => (buffer ??= import("hyparquet").then(({ asyncBufferFromUrl }) => asyncBufferFromUrl({ url, byteLength, requestInit, fetch: metered })));

  async function read(names: string[], { signal, onProgress }: ParquetQueryOptions) {
    const missing = names.filter((name) => layout.columns.includes(name) && !columns.has(name));
    if (!missing.length) return;
    signal?.throwIfAborted();
    const total = missing.reduce((sum, name) => sum + (layout.columnBytes.get(name) ?? 0), 0);
    const controller = new AbortController();
    const stop = () => controller.abort(signal?.reason);
    signal?.addEventListener("abort", stop);
    // Ranges are joined when they sit close together, so a little more than the columns can arrive: never past the total.
    const op = { controller, read: 0, report: () => onProgress?.(Math.min(op.read, total), total) };
    reading = op;
    op.report();
    try {
      const [{ parquetRead }, { compressors }, file] = await Promise.all([import("hyparquet"), import("hyparquet-compressors"), open()]);
      const chunks = new Map<string, ColumnData[]>(missing.map((name) => [name, []]));
      // A few row groups at a time: all at once would hold every group's pages in memory, one by one would wait on
      // the network for each.
      let next = 0;
      const lane = async () => {
        while (next < layout.groups.length) {
          const [rowStart, rowEnd] = layout.groups[next++]!;
          controller.signal.throwIfAborted();
          await parquetRead({ file, metadata, compressors, columns: missing, rowStart, rowEnd, onChunk: (chunk) => chunks.get(chunk.columnName)?.push(chunk) });
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, layout.groups.length) }, lane));
      controller.signal.throwIfAborted();
      for (const [name, parts] of chunks) columns.set(name, flatten(parts, numRows));
    } catch (err) {
      controller.abort();
      throw err;
    } finally {
      reading = null;
      signal?.removeEventListener("abort", stop);
    }
  }

  // One read at a time: a second query waits for the first one's columns instead of fetching them again.
  let queue: Promise<void> = Promise.resolve();
  function load(names: string[], options: ParquetQueryOptions): Promise<void> {
    const run = queue.then(() => read(names, options));
    queue = run.catch(() => undefined);
    return run;
  }

  // The last answer is kept: turning a page, or sorting the rows a search found, starts from it.
  let selected: { key: string; rows: Uint32Array | null } | null = null;
  let ordered: { key: string; rows: Uint32Array | null } | null = null;
  let keys: { column: string; keys: ArrayLike<number> } | null = null;

  /** The rows a search and filter keep, in file order; null for every row. */
  function select(query: ParquetQuery): { key: string; rows: Uint32Array | null } {
    const text = query.search?.trim().toLowerCase() ?? "";
    const key = JSON.stringify([text ? query.columns : null, text, query.filter ?? null]);
    if (selected?.key === key) return selected;
    let rows: Uint32Array | null = null;
    if (text || query.filter) {
      const searched = text
        ? query.columns.map((name) => columns.get(name)).filter((column): column is Column => !!column && (!isTyped(column) || numbersCanHold(text)))
        : [];
      const filtered = query.filter ? [...filterColumns(query.filter)].map((name) => [name, columns.get(name)] as const) : [];
      const props: Record<string, unknown> = {};
      const kept = new Uint32Array(numRows);
      let count = 0;
      for (let row = 0; row < numRows; row++) {
        if (query.filter) {
          for (const [name, column] of filtered) props[name] = column?.[row];
          if (!evaluateFilter(query.filter, props)) continue;
        }
        if (text) {
          let found = false;
          for (let c = 0; c < searched.length && !found; c++) {
            const value = searched[c]![row];
            found = !blank(value) && String(value).toLowerCase().includes(text);
          }
          if (!found) continue;
        }
        kept[count++] = row;
      }
      rows = kept.slice(0, count);
    }
    return (selected = { key, rows });
  }

  /** The selected rows in the query's order. */
  function order(query: ParquetQuery): Uint32Array | null {
    const selection = select(query);
    const column = query.sort ? columns.get(query.sort.column) : undefined;
    if (!query.sort || !column) return selection.rows;
    const key = `${selection.key}|${query.sort.column}|${query.sort.dir}`;
    if (ordered?.key === key) return ordered.rows;
    if (keys?.column !== query.sort.column) keys = { column: query.sort.column, keys: sortKeys(column, numRows) };
    const by = keys.keys;
    const dir = query.sort.dir;
    const rows = selection.rows ? selection.rows.slice() : Uint32Array.from({ length: numRows }, (_, i) => i);
    // Blanks last whichever way it is sorted, and equal values in file order.
    rows.sort((a, b) => {
      const x = by[a]!;
      const y = by[b]!;
      if (x !== x || y !== y) return x !== x && y !== y ? a - b : x !== x ? 1 : -1;
      return x < y ? -dir : x > y ? dir : a - b;
    });
    ordered = { key, rows };
    return rows;
  }

  return {
    async query(query, rowStart, rowEnd, options = {}) {
      await load(queryColumns(query), options);
      const rows = order(query);
      const total = rows ? rows.length : numRows;
      const shown = query.columns.map((name) => [name, columns.get(name)] as const);
      const page: ParquetQueryRow[] = [];
      for (let i = Math.max(0, rowStart); i < Math.min(rowEnd, total); i++) {
        const row = rows ? rows[i]! : i;
        const props: Record<string, unknown> = {};
        for (const [name, column] of shown) props[name] = column?.[row];
        page.push({ row, props });
      }
      return { total, rows: page };
    },
    async bounds(row) {
      if (!layout.bboxColumn) return undefined;
      const [{ parquetReadObjects }, { compressors }, file] = await Promise.all([import("hyparquet"), import("hyparquet-compressors"), open()]);
      const [found] = await parquetReadObjects({
        file,
        metadata,
        compressors,
        columns: [layout.bboxColumn],
        rowStart: row,
        rowEnd: row + 1,
        useOffsetIndex: true,
      });
      return toBBox(found?.[layout.bboxColumn]);
    },
  };
}
