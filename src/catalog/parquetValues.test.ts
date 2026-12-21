// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { parquetWriteBuffer } from "hyparquet-writer";
import { conditionsToFilter } from "./filter";
import { openParquetPager } from "./parquetPages";
import { QUERY_LIMITS } from "./parquetValues";

afterEach(() => vi.unstubAllGlobals());

const N = 1000;
const KINDS = ["Zürich", "bern", "Äsch", "chur"];
/** A row's figure; every seventh row has none. */
const residents = (i: number) => (i % 7 === 0 ? null : (i * 37) % 1000);
const ROWS = Array.from({ length: N }, (_, i) => i);
/** Rows with a figure, highest first. */
const BY_RESIDENTS = ROWS.filter((i) => residents(i) !== null).sort((a, b) => residents(b)! - residents(a)! || a - b);
let seed = 1;
const buf = parquetWriteBuffer({
  columnData: [
    { name: "name", data: Array.from({ length: N }, (_, i) => `Place ${i}`) },
    { name: "kind", data: Array.from({ length: N }, (_, i) => KINDS[i % 4]!) },
    { name: "residents", data: ROWS.map(residents) },
    { name: "parcel", data: Array.from({ length: N }, (_, i) => BigInt(9_000_000_000 - i)) },
    { name: "bbox", data: Array.from({ length: N }, (_, i) => ({ xmin: i, ymin: i + 1, xmax: i + 2, ymax: i + 3 })) },
    // Stands in for WKB: bytes a search or sort must never fetch.
    {
      name: "geometry",
      data: Array.from({ length: N }, () => new Uint8Array(2000).map(() => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24)),
    },
  ],
  schema: [
    { name: "root", num_children: 6 },
    { name: "name", type: "BYTE_ARRAY", converted_type: "UTF8", repetition_type: "OPTIONAL" },
    { name: "kind", type: "BYTE_ARRAY", converted_type: "UTF8", repetition_type: "OPTIONAL" },
    { name: "residents", type: "INT32", repetition_type: "OPTIONAL" },
    { name: "parcel", type: "INT64", repetition_type: "REQUIRED" },
    { name: "bbox", num_children: 4, repetition_type: "OPTIONAL" },
    { name: "xmin", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "ymin", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "xmax", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "ymax", type: "DOUBLE", repetition_type: "REQUIRED" },
    { name: "geometry", type: "BYTE_ARRAY", repetition_type: "OPTIONAL" },
  ],
  rowGroupSize: 100,
  kvMetadata: [
    {
      key: "geo",
      value: JSON.stringify({
        version: "1.1.0",
        primary_column: "geometry",
        columns: { geometry: { encoding: "WKB", covering: { bbox: { xmin: ["bbox", "xmin"] } } } },
      }),
    },
  ],
});

const COLUMNS = ["name", "kind", "residents", "parcel"];

/** A host that serves byte ranges, records every request, and can be made to wait. */
function rangedHost() {
  const host = { calls: [] as number[], hold: null as Promise<void> | null };
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-length": String(buf.byteLength) } });
    const [a, b] = new Headers(init?.headers).get("range")!.replace("bytes=", "").split("-").map(Number);
    if (host.hold) await Promise.race([host.hold, new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)))]);
    init?.signal?.throwIfAborted();
    const part = buf.slice(a!, b! + 1);
    host.calls.push(part.byteLength);
    return new Response(part, { status: 206 });
  });
  return host;
}
const fetched = (host: { calls: number[] }, from = 0) => host.calls.slice(from).reduce((sum, bytes) => sum + bytes, 0);

// Each test opens the file under its own address: pagers are kept by URL, and so is what they have read.
let files = 0;
const open = () => openParquetPager(`https://x.test/big-${files++}.parquet`);

describe("searching and sorting a large table", () => {
  it("sorts by a column after reading the plain columns whole, never the geometry", async () => {
    const host = rangedHost();
    const pager = await open();
    const query = { columns: COLUMNS, sort: { column: "residents", dir: -1 as const } };
    const cost = pager.queryBytes(query);
    expect(cost).toBeGreaterThan(0);
    const opened = host.calls.length;
    const page = await pager.query(query, 0, 3);
    expect(page.total).toBe(N);
    expect(page.rows.map((r) => r.row)).toEqual(BY_RESIDENTS.slice(0, 3));
    // 27 x 37 = 999, the highest figure.
    expect(page.rows[0]).toEqual({ row: 27, props: { name: "Place 27", kind: "chur", residents: 999, parcel: 9_000_000_000 - 27 } });
    // What it said it would read, give or take the gaps between neighbouring ranges, and none of the 2 MB of geometry.
    expect(fetched(host, opened)).toBeGreaterThanOrEqual(cost);
    expect(fetched(host, opened)).toBeLessThan(cost * 1.2);
    expect(cost).toBeLessThan(60_000);

    // The other way, another column, the next page: all from memory.
    const read = host.calls.length;
    const up = await pager.query({ columns: COLUMNS, sort: { column: "residents", dir: 1 } }, 0, 2);
    expect(up.rows.map((r) => r.row)).toEqual(BY_RESIDENTS.slice(-2).reverse());
    const byParcel = await pager.query({ columns: COLUMNS, sort: { column: "parcel", dir: 1 } }, 10, 12);
    expect(byParcel.rows.map((r) => r.row)).toEqual([989, 988]);
    expect(host.calls.length).toBe(read);
  });

  it("puts blanks last both ways and keeps equal values in file order", async () => {
    rangedHost();
    const pager = await open();
    for (const dir of [1, -1] as const) {
      const page = await pager.query({ columns: COLUMNS, sort: { column: "residents", dir } }, 0, N);
      const blanks = page.rows.slice(-143);
      expect(blanks.every((r) => r.props.residents === null || r.props.residents === undefined)).toBe(true);
      expect(blanks.map((r) => r.row)).toEqual(Array.from({ length: 143 }, (_, i) => i * 7));
      expect(page.rows.slice(0, -143).some((r) => r.props.residents === null || r.props.residents === undefined)).toBe(false);
    }
    // Four kinds, 250 rows each: within a kind, rows stay as the file has them.
    const kinds = await pager.query({ columns: COLUMNS, sort: { column: "kind", dir: 1 } }, 0, N);
    expect(kinds.rows.slice(0, 3).map((r) => r.row)).toEqual([2, 6, 10]);
  });

  it("sorts text by the alphabet, not by character code", async () => {
    rangedHost();
    const pager = await open();
    const page = await pager.query({ columns: ["kind"], sort: { column: "kind", dir: 1 } }, 0, N);
    // By character code the capital Z would come first and the Ä last.
    expect([...new Set(page.rows.map((r) => r.props.kind))]).toEqual(["Äsch", "bern", "chur", "Zürich"]);
  });

  it("finds text in any shown column, whatever its case, and sorts what it found", async () => {
    rangedHost();
    const pager = await open();
    const found = await pager.query({ columns: COLUMNS, search: " PLACE 51 " }, 0, 50);
    expect(found.total).toBe(11);
    expect(found.rows.map((r) => r.row)).toEqual([51, 510, 511, 512, 513, 514, 515, 516, 517, 518, 519]);
    const sorted = await pager.query({ columns: COLUMNS, search: "place 51", sort: { column: "residents", dir: -1 } }, 0, 2);
    expect(sorted.rows.map((r) => r.row)).toEqual(BY_RESIDENTS.filter((i) => `Place ${i}`.startsWith("Place 51")).slice(0, 2));
    // A number is found as it is written; a column that isn't shown is not searched.
    expect((await pager.query({ columns: COLUMNS, search: "8999999990" }, 0, 5)).rows.map((r) => r.row)).toEqual([10]);
    expect((await pager.query({ columns: ["name"], search: "zürich" }, 0, 5)).total).toBe(0);
    expect((await pager.query({ columns: ["name", "kind"], search: "zürich" }, 0, 5)).total).toBe(250);
  });

  it("applies the map's filter, on a column that isn't shown too", async () => {
    rangedHost();
    const pager = await open();
    const filter = conditionsToFilter([
      { column: "residents", op: ">=", value: 990 },
      { column: "kind", op: "==", value: "chur" },
    ]);
    const page = await pager.query({ columns: ["name"], filter, sort: { column: "name", dir: 1 } }, 0, 10);
    const expected = ROWS.filter((i) => (residents(i) ?? 0) >= 990 && KINDS[i % 4] === "chur");
    expect(expected.length).toBeGreaterThan(0);
    expect(page.total).toBe(expected.length);
    expect(page.rows.map((r) => r.row).sort((a, b) => a - b)).toEqual(expected);
    expect(Object.keys(page.rows[0]!.props)).toEqual(["name"]);
  });

  it("reports what it has read, and stops when cancelled", async () => {
    const host = rangedHost();
    const pager = await open();
    const query = { columns: COLUMNS, search: "place" };
    let release = () => {};
    host.hold = new Promise<void>((r) => (release = r));
    const controller = new AbortController();
    const progress: [number, number][] = [];
    const stopped = pager.query(query, 0, 5, { signal: controller.signal, onProgress: (read, total) => progress.push([read, total]) });
    await vi.waitFor(() => expect(progress.length).toBeGreaterThan(0));
    controller.abort();
    await expect(stopped).rejects.toMatchObject({ name: "AbortError" });
    expect(progress[0]).toEqual([0, pager.queryBytes(query)]);

    // Asked again, it reads the columns from the start and says how far it is.
    release();
    host.hold = null;
    progress.length = 0;
    const page = await pager.query(query, 0, 5, { onProgress: (read, total) => progress.push([read, total]) });
    expect(page.total).toBe(N);
    expect(progress.at(-1)).toEqual([pager.queryBytes(query), pager.queryBytes(query)]);
    expect(progress.every(([read, total], i) => read <= total && (i === 0 || read >= progress[i - 1]![0]))).toBe(true);
  });

  it("reads one row's bounds on its own", async () => {
    const host = rangedHost();
    const pager = await open();
    expect(pager.hasBounds).toBe(true);
    const opened = host.calls.length;
    expect(await pager.bounds(555)).toEqual([555, 556, 557, 558]);
    expect(fetched(host, opened)).toBeLessThan(5_000);
  });

  it("refuses a table with more rows or values than a browser should hold", async () => {
    rangedHost();
    const pager = await open();
    const query = { columns: COLUMNS };
    const limits = { ...QUERY_LIMITS };
    try {
      QUERY_LIMITS.rows = N - 1;
      expect(pager.queryBytes(query)).toBe(Infinity);
      QUERY_LIMITS.rows = N;
      QUERY_LIMITS.values = N * 4 - 1;
      expect(pager.queryBytes(query)).toBe(Infinity);
      // Fewer columns, fewer values.
      expect(pager.queryBytes({ columns: ["name"] })).toBeLessThan(Infinity);
    } finally {
      Object.assign(QUERY_LIMITS, limits);
    }
  });
});
