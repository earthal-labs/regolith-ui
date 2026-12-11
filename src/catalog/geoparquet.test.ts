// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { parquetWriteBuffer } from "hyparquet-writer";
import { readGeoParquet } from "./geoparquet";

afterEach(() => vi.unstubAllGlobals());

describe("readGeoParquet", () => {
  it("reads a plain table (values joined to boundaries by a key) only when asked, as rows without geometry", async () => {
    const buf = parquetWriteBuffer({
      columnData: [
        { name: "GEOID", data: ["01", "02"], type: "STRING" },
        { name: "high_f", data: [71, 64], type: "INT32" },
      ],
    });
    // hyparquet asks for the size with HEAD, then reads byte ranges.
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const range = headers.get("range");
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-length": String(buf.byteLength) } });
      if (range) {
        const [a, b] = range.replace("bytes=", "").split("-").map(Number);
        return new Response(buf.slice(a!, b! + 1), { status: 206 });
      }
      return new Response(buf, { status: 200 });
    });
    await expect(readGeoParquet("https://x.test/values.parquet")).rejects.toThrow("no GeoParquet geometry column");
    const fc = await readGeoParquet("https://x.test/values.parquet", { allowPlain: true });
    expect(fc.features.map((f) => [f.geometry, f.properties])).toEqual([
      [null, { GEOID: "01", high_f: 71 }],
      [null, { GEOID: "02", high_f: 64 }],
    ]);
  });
});
