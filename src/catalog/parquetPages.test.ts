// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { parquetWriteBuffer } from "hyparquet-writer";
import { openParquetPager } from "./parquetPages";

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
