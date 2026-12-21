// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { parquetWriteBuffer } from "hyparquet-writer";
import { openParquetPager, pagerFor, ParquetTooLargeError } from "./parquetPages";
import { orderRows } from "./tableOrder";

afterEach(() => vi.unstubAllGlobals());

const N = 1000;
let seed = 1;
const buf = parquetWriteBuffer({
  columnData: [
    { name: "name", data: Array.from({ length: N }, (_, i) => `place ${i}`), type: "STRING" },
    { name: "residents", data: Array.from({ length: N }, (_, i) => i * 10), type: "INT32" },
    // Stands in for WKB: bytes the table must never fetch.
    {
      name: "geometry",
      data: Array.from({ length: N }, () => new Uint8Array(2000).map(() => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24)),
      type: "BYTE_ARRAY",
    },
  ],
  rowGroupSize: 100,
  kvMetadata: [{ key: "geo", value: JSON.stringify({ version: "1.1.0", primary_column: "geometry", columns: { geometry: { encoding: "WKB" } } }) }],
});

/** A host that serves byte ranges and records every request. */
function rangedHost({ compresses = false } = {}) {
  const calls: { range: string | null; bytes: number }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const headers: Record<string, string> = { "content-length": String(buf.byteLength) };
    if (compresses) headers["content-encoding"] = "gzip";
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers });
    const range = new Headers(init?.headers).get("range");
    if (range) {
      const [a, b] = range.replace("bytes=", "").split("-").map(Number);
      const part = buf.slice(a!, b! + 1);
      calls.push({ range, bytes: part.byteLength });
      return new Response(part, { status: 206 });
    }
    calls.push({ range: null, bytes: buf.byteLength });
    return new Response(buf, { status: 200 });
  });
  return calls;
}

describe("openParquetPager", () => {
  it("reads one page of a large file over ranged requests, without geometry or the rest of the file", async () => {
    const calls = rangedHost();
    const pager = await openParquetPager("https://x.test/big.parquet");
    expect(pager.numRows).toBe(N);
    expect(pager.columns).toEqual(["name", "residents"]);
    const opened = calls.length;
    const rows = await pager.read(510, 525);
    expect(rows).toHaveLength(15);
    expect(rows[0]!.props).toEqual({ name: "place 510", residents: 5100 });
    expect(rows.at(-1)!.props).toEqual({ name: "place 524", residents: 5240 });
    // Never the whole file: the footer (one ranged read of its tail), then only the page's two small columns, not the
    // 2 MB of geometry.
    expect(calls.every((c) => c.range)).toBe(true);
    expect(calls.slice(opened).reduce((n, c) => n + c.bytes, 0)).toBeLessThan(5_000);
    // Rows 510-525 sit in one row group; 590-610 straddle two.
    expect(pager.bytesFor(590, 610)).toBeGreaterThan(pager.bytesFor(510, 525));
  });

  it("refuses to download the whole file when the server can't serve ranges", async () => {
    const calls = rangedHost({ compresses: true });
    await expect(openParquetPager("https://x.test/compressed.parquet")).rejects.toThrow("can't be read in parts");
    expect(calls).toEqual([]);
  });
});

// A table to search and sort: 1,000 rows in ten row groups, with repeats, gaps, numbers, dates and flags.
const COUNTIES = ["Ada", "Boise", "Canyon", "ada county", "Élmore", "Zeta"];
const table = {
  name: Array.from({ length: N }, (_, i) => (i % 97 === 5 ? `Rose Garden ${i}` : `place ${i}`)),
  county: Array.from({ length: N }, (_, i) => (i % 11 === 3 ? null : COUNTIES[(i * 7) % COUNTIES.length]!)),
  acres: Array.from({ length: N }, (_, i) => (i % 13 === 0 ? null : ((i * 37) % 101) / 4)),
  parcels: Array.from({ length: N }, (_, i) => (i * 7919) % 1000),
  opened: Array.from({ length: N }, (_, i) => new Date(Date.UTC(2020, 0, 1 + (i % 400)))),
  listed: Array.from({ length: N }, (_, i) => i % 3 === 0),
};
const tableBuf = parquetWriteBuffer({
  columnData: [
    { name: "name", data: table.name, type: "STRING" },
    { name: "county", data: table.county, type: "STRING" },
    { name: "acres", data: table.acres, type: "DOUBLE" },
    { name: "parcels", data: table.parcels, type: "INT32" },
    { name: "opened", data: table.opened, type: "TIMESTAMP" },
    { name: "listed", data: table.listed, type: "BOOLEAN" },
    { name: "geometry", data: Array.from({ length: N }, () => new Uint8Array(1000).fill(7)), type: "BYTE_ARRAY" },
  ],
  rowGroupSize: 100,
  kvMetadata: [{ key: "geo", value: JSON.stringify({ version: "1.1.0", primary_column: "geometry", columns: { geometry: { encoding: "WKB" } } }) }],
});
const COLUMNS = ["name", "county", "acres", "parcels", "opened", "listed"];
const shownAs = (column: keyof typeof table, i: number): unknown => {
  const v = table[column][i];
  return v instanceof Date ? v.toISOString() : v;
};

/** The table's pager over a buffer that counts what is read of it. */
async function countingPager(batchBytes?: number) {
  const reads: number[] = [];
  const file = {
    byteLength: tableBuf.byteLength,
    slice(start: number, end?: number) {
      const part = tableBuf.slice(start, end);
      reads.push(part.byteLength);
      return Promise.resolve(part);
    },
  };
  const { parquetMetadataAsync } = await import("hyparquet");
  const pager = await pagerFor(file, await parquetMetadataAsync(tableBuf), { batchBytes });
  reads.length = 0;
  return { pager, read: () => reads.reduce((a, b) => a + b, 0) };
}

/** What the in-memory table does with the same rows: the answers a large file has to match. */
function inMemory(query: string, sort: { column: keyof typeof table; dir: 1 | -1 } | null): number[] {
  const q = query.trim().toLowerCase();
  let rows = Array.from({ length: N }, (_, i) => i);
  if (q)
    rows = rows.filter((i) =>
      COLUMNS.some((c) =>
        String(shownAs(c as keyof typeof table, i) ?? "")
          .toLowerCase()
          .includes(q),
      ),
    );
  if (sort)
    rows = [...rows].sort((a, b) => {
      const x = shownAs(sort.column, a);
      const y = shownAs(sort.column, b);
      if (x === y) return 0;
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  return rows;
}

describe("a large table's search and sort", () => {
  it("finds the rows that hold a text, as the in-memory table does, without reading number columns or geometry", async () => {
    const { pager, read } = await countingPager();
    expect(pager.columns).toEqual(COLUMNS);
    const progress: [number, number][] = [];
    const rows = await pager.search("  Rose garden ", COLUMNS, { onProgress: (done, total) => progress.push([done, total]) });
    expect(Array.from(rows)).toEqual(inMemory("rose garden", null));
    expect(rows.length).toBe(11);
    // Letters can't be in a number, a date or a flag: only the two text columns were read, and it said so as it went.
    const text = read();
    expect(text).toBeLessThan(20_000);
    expect(progress.at(-1)).toEqual([text, text]);

    // Digits could be anywhere: every plain column is read, and still not the megabyte of geometry.
    expect(Array.from(await pager.search("101", COLUMNS))).toEqual(inMemory("101", null));
    expect(read() - text).toBeGreaterThan(text);
    expect(read()).toBeLessThan(100_000);

    expect(Array.from(await pager.search("ada", COLUMNS))).toEqual(inMemory("ada", null));
    expect(Array.from(await pager.search("2020-03", COLUMNS))).toEqual(inMemory("2020-03", null));
    expect(Array.from(await pager.search("tru", COLUMNS))).toEqual(inMemory("tru", null));
    expect(Array.from(await pager.search("no such thing", COLUMNS))).toEqual([]);
    // Only the columns asked for are searched.
    expect(Array.from(await pager.search("ada", ["name"]))).toEqual([]);
  });

  it.each([
    ["acres", 1],
    ["acres", -1],
    ["county", 1],
    ["county", -1],
    ["parcels", -1],
    ["opened", 1],
    ["listed", -1],
  ] as const)("sorts by %s (%i) as the in-memory table does: ties in file order, gaps last", async (column, dir) => {
    const { pager, read } = await countingPager();
    const ranks = await pager.rank(column);
    // One column of the file, not its rows.
    expect(read()).toBeLessThan(12_000);
    expect(Array.from(orderRows(pager.numRows, null, { ranks, dir })!)).toEqual(inMemory("", { column, dir }));
    // With a search: the matches alone, in the same order.
    const matches = await pager.search("ada", COLUMNS);
    expect(Array.from(orderRows(pager.numRows, matches, { ranks, dir })!)).toEqual(inMemory("ada", { column, dir }));
    // The other direction of the same column reads nothing more.
    const before = read();
    await pager.rank(column);
    expect(read()).toBe(before);
  });

  it("reads the rows a sorted page points to, in that order, from the row groups that hold them", async () => {
    const { pager, read } = await countingPager();
    const order = orderRows(pager.numRows, null, { ranks: await pager.rank("parcels"), dir: 1 })!;
    const sorted = read();
    const page = order.subarray(0, 5);
    const rows = await pager.readRows(page, { also: order.subarray(5, 200) });
    expect(rows.map((r) => r.props.parcels)).toEqual([0, 1, 2, 3, 4]);
    expect(rows.map((r) => r.props.name)).toEqual(Array.from(page, (i) => table.name[i]));
    expect(rows[0]!.props).toEqual(Object.fromEntries(COLUMNS.map((c) => [c, shownAs(c as keyof typeof table, page[0]!)])));
    const first = read() - sorted;
    expect(first).toBeLessThan(60_000);

    // Rows of later pages that sat in the row groups just read are kept: asking for them reads nothing.
    const kept = Array.from(order.subarray(5, 200)).filter((row) => Array.from(page).some((p) => Math.floor(p / 100) === Math.floor(row / 100)));
    expect(kept.length).toBeGreaterThan(50);
    const again: number[] = [];
    const next = await pager.readRows(kept.slice(0, 25), { onProgress: (done) => again.push(done) });
    expect(next.map((r) => r.props.name)).toEqual(kept.slice(0, 25).map((i) => table.name[i]));
    expect(again).toEqual([]);
    expect(read() - sorted).toBe(first);
    // Going back a page reads nothing either.
    await pager.readRows(page);
    expect(read() - sorted).toBe(first);
  });

  it("gives the same answers when it may only decode a little at a time", async () => {
    // Small enough that every row group is read on its own, and its columns one or two at a time: what a file with
    // row groups of a million rows comes to.
    const { pager } = await countingPager(1500);
    expect(Array.from(await pager.search("ada", COLUMNS))).toEqual(inMemory("ada", null));
    expect(Array.from(await pager.search("101", COLUMNS))).toEqual(inMemory("101", null));
    const ranks = await pager.rank("county");
    const order = orderRows(pager.numRows, await pager.search("9", COLUMNS), { ranks, dir: -1 })!;
    expect(Array.from(order)).toEqual(inMemory("9", { column: "county", dir: -1 }));
    const rows = await pager.readRows(order.subarray(0, 30));
    expect(rows.map((r) => r.props)).toEqual(
      Array.from(order.subarray(0, 30), (i) => Object.fromEntries(COLUMNS.map((c) => [c, shownAs(c as keyof typeof table, i)]))),
    );
  });

  it("turns down a read past its limit before fetching anything, and stops when told to", async () => {
    const { pager, read } = await countingPager();
    await expect(pager.search("rose", COLUMNS, { maxBytes: 1000 })).rejects.toBeInstanceOf(ParquetTooLargeError);
    await expect(pager.rank("name", { maxBytes: 1000 })).rejects.toBeInstanceOf(ParquetTooLargeError);
    await expect(pager.readRows([5, 950], { maxBytes: 1000 })).rejects.toBeInstanceOf(ParquetTooLargeError);
    expect(read()).toBe(0);
    // A search that fits still runs, and a column no search can match costs nothing.
    expect((await pager.search("rose", ["parcels", "acres"], { maxBytes: 1000 })).length).toBe(0);
    expect(read()).toBe(0);

    const control = new AbortController();
    const stopped = pager.search("garden", COLUMNS, { signal: control.signal, onProgress: () => control.abort() });
    await expect(stopped).rejects.toMatchObject({ name: "AbortError" });
    // Stopped after its first part: nowhere near the whole of the text columns.
    expect(read()).toBeLessThan(8_000);
  });
});
