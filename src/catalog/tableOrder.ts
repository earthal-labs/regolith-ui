/**
 * Search and sort for a table too large to hold as rows: a column's values become ranks, a search becomes a list of
 * row numbers, and the two combine into the order to show. The same answers as the in-memory table gives, so a large
 * file sorts and searches like a small one.
 */

/** Where each row of a table falls when one column is sorted from smallest to largest. */
export interface ColumnRanks {
  /** For each row, how many different values sort before its own. A row with no value has `distinct`. */
  ranks: Uint32Array;
  /** How many different values the column holds. */
  distinct: number;
}

// How long a sort may hold the page before it lets the browser draw and take input.
const SLICE_MS = 16;

/** Lets the browser draw and take input, then carries on. Rejects with the signal's reason once it has stopped the work. */
export async function breathe(signal?: AbortSignal): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  // Where the browser can resume us straight after its own work, let it: a timer waits four milliseconds or more.
  if (scheduler?.yield) await scheduler.yield();
  else await new Promise((resolve) => setTimeout(resolve, 0));
  signal?.throwIfAborted();
}

/** Long work in slices: `due()` says when the page has been held long enough, `rest()` gives it its turn. */
function inSlices(signal?: AbortSignal) {
  let since = performance.now();
  return {
    due: () => performance.now() - since > SLICE_MS,
    async rest() {
      await breathe(signal);
      since = performance.now();
    },
  };
}

/**
 * Sorts row numbers by `compare`. A merge sort done a slice at a time: a million names take a second or more to
 * compare, and the page must stay alive (and able to cancel) meanwhile.
 */
async function sortIndices(rows: Uint32Array, compare: (a: number, b: number) => number, signal?: AbortSignal): Promise<Uint32Array> {
  const n = rows.length;
  let from: Uint32Array = rows;
  let to: Uint32Array = new Uint32Array(n);
  const slice = inSlices(signal);
  let steps = 0;
  for (let width = 1; width < n; width *= 2) {
    for (let lo = 0; lo < n; lo += 2 * width) {
      const mid = Math.min(lo + width, n);
      const hi = Math.min(lo + 2 * width, n);
      let a = lo;
      let b = mid;
      for (let out = lo; out < hi; out++) {
        to[out] = a < mid && (b >= hi || !(compare(from[a]!, from[b]!) > 0)) ? from[a++]! : from[b++]!;
        if ((++steps & 1023) === 0 && slice.due()) await slice.rest();
      }
    }
    [from, to] = [to, from];
  }
  return from;
}

/**
 * Ranks a column's values the way the table sorts them: numbers by size, anything else as text in the reader's own
 * alphabet, and rows without a value last. Values that sort alike share a rank.
 */
export async function rankValues(values: ArrayLike<unknown>, signal?: AbortSignal): Promise<ColumnRanks> {
  signal?.throwIfAborted();
  const n = values.length;
  const ranks = new Uint32Array(n);
  const blank = (v: unknown) => v === null || v === undefined || (typeof v === "number" && Number.isNaN(v));
  const slice = inSlices(signal);
  /** One pass over the rows, in slices. */
  const pass = async (row: (i: number) => void) => {
    for (let i = 0; i < n; i++) {
      row(i);
      if ((i & 8191) === 8191 && slice.due()) await slice.rest();
    }
  };
  let numeric = true;
  let filled = 0;
  await pass((i) => {
    const v = values[i];
    if (blank(v)) return;
    filled++;
    if (typeof v !== "number") numeric = false;
  });

  let distinct = 0;
  if (numeric) {
    const rows = new Uint32Array(filled);
    let k = 0;
    await pass((i) => {
      if (!blank(values[i])) rows[k++] = i;
    });
    const sorted = await sortIndices(rows, (a, b) => (values[a] as number) - (values[b] as number), signal);
    for (let k = 0; k < filled; k++) {
      if (k > 0 && values[sorted[k]!] !== values[sorted[k - 1]!]) distinct++;
      ranks[sorted[k]!] = distinct;
    }
    if (filled) distinct++;
  } else {
    // Text repeats (a county, a land use): compare each different value once, not each row.
    const codes = new Map<string, number>();
    const words: string[] = [];
    const codeOf = new Uint32Array(n);
    await pass((i) => {
      const v = values[i];
      if (blank(v)) return;
      const word = String(v);
      let code = codes.get(word);
      if (code === undefined) {
        code = words.length;
        codes.set(word, code);
        words.push(word);
      }
      codeOf[i] = code;
    });
    const collator = new Intl.Collator();
    const sorted = await sortIndices(
      Uint32Array.from(words, (_, i) => i),
      (a, b) => collator.compare(words[a]!, words[b]!),
      signal,
    );
    const rankOf = new Uint32Array(words.length);
    for (let k = 0; k < sorted.length; k++) {
      if (k > 0 && collator.compare(words[sorted[k]!]!, words[sorted[k - 1]!]!) !== 0) distinct++;
      rankOf[sorted[k]!] = distinct;
    }
    if (words.length) distinct++;
    await pass((i) => {
      if (!blank(values[i])) ranks[i] = rankOf[codeOf[i]!]!;
    });
  }
  await pass((i) => {
    if (blank(values[i])) ranks[i] = distinct;
  });
  return { ranks, distinct };
}

/**
 * The rows to show, in order: the rows a search matched (all of them without one), sorted by a column's ranks when
 * there is a sort. Rows that sort alike stay in file order, and rows without a value come last in both directions.
 * Null when there is nothing to do: every row, in file order.
 */
export function orderRows(numRows: number, matches: Uint32Array | null, sort: { ranks: ColumnRanks; dir: 1 | -1 } | null): Uint32Array | null {
  if (!sort) return matches;
  const { ranks, distinct } = sort.ranks;
  const count = matches ? matches.length : numRows;
  const place = (row: number) => {
    const rank = ranks[row]!;
    return rank === distinct || sort.dir === 1 ? rank : distinct - 1 - rank;
  };
  // A counting sort: one pass to size each rank's run, one to drop every row into its run.
  const next = new Uint32Array(distinct + 2);
  for (let i = 0; i < count; i++) next[place(matches ? matches[i]! : i) + 1]!++;
  for (let r = 1; r < next.length; r++) next[r]! += next[r - 1]!;
  const out = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const row = matches ? matches[i]! : i;
    out[next[place(row)]!++] = row;
  }
  return out;
}

/** The text a search reads a value as: what the table would show before formatting, in lower case. */
export function searchText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.toLowerCase();
  if (typeof value === "bigint") return String(Number(value));
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().toLowerCase();
  // A nested value (a list, a struct) isn't shown in the table, so it isn't searched.
  return typeof value === "object" ? "" : String(value).toLowerCase();
}

/** Which kind of values a column holds, as far as a search cares. */
export type SearchKind = "number" | "time" | "boolean" | "text";

/**
 * Whether a column of this kind could hold `query` (already lower case) at all. Letters can't be in a number, so a
 * search for a name skips every number column without reading it.
 */
export function couldHold(kind: SearchKind, query: string): boolean {
  if (kind === "boolean") return "true".includes(query) || "false".includes(query);
  if (kind === "number") return /^[\d.+\-e]*$/.test(query) || "-infinity".includes(query) || "nan".includes(query);
  if (kind === "time") return /^[\d.+\-e:tz]*$/.test(query);
  return true;
}
