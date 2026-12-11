import { writeArrayBuffer } from "geotiff";
import { describe, expect, it } from "vitest";
import { physicalValue, pixelAt, samplePointSeries, sampleCogAt, toMercator } from "./pointSample";

/** A 4x2 uint8 GeoTIFF over [-100, 30, -60, 50] in lon/lat (10 degrees a pixel), values 0..7 row by row. */
function tinyTiff(offset = 0): ArrayBuffer {
  const v = new Uint8Array(8).map((_, i) => i + offset);
  v[7] = 255; // nodata in the bottom-right pixel
  return writeArrayBuffer(v, {
    width: 4,
    height: 2,
    BitsPerSample: [8],
    SampleFormat: [1],
    ModelPixelScale: [10, 10, 0],
    ModelTiepoint: [0, 0, 0, -100, 50, 0],
    GTModelTypeGeoKey: 2,
    GTRasterTypeGeoKey: 1,
    GeographicTypeGeoKey: 4326,
    GDAL_NODATA: "255",
  }) as ArrayBuffer;
}

/** A fetch that serves files from memory and honours Range, counting requests. */
function rangeFetch(files: Record<string, ArrayBuffer>) {
  const log: string[] = [];
  const fn = async (url: string, init?: RequestInit) => {
    const file = files[url];
    if (!file) return new Response(null, { status: 404 });
    const range = new Headers(init?.headers).get("Range");
    log.push(`${url} ${range ?? "all"}`);
    const m = range?.match(/bytes=(\d+)-(\d+)/);
    if (!m) return new Response(file, { status: 200 });
    const start = Number(m[1]);
    const end = Math.min(file.byteLength - 1, Number(m[2]));
    return new Response(file.slice(start, end + 1), {
      status: 206,
      headers: { "Content-Range": `bytes ${start}-${end}/${file.byteLength}`, "Content-Length": String(end - start + 1) },
    });
  };
  return { fn, log };
}

describe("point sampling", () => {
  it("finds the pixel under a point, and nothing outside the image", () => {
    expect(pixelAt([-100, 30, -60, 50], 4, 2, -95, 45)).toEqual([0, 0]);
    expect(pixelAt([-100, 30, -60, 50], 4, 2, -61, 31)).toEqual([3, 1]);
    // The east and south edges belong to the last pixel, not one past it.
    expect(pixelAt([-100, 30, -60, 50], 4, 2, -60, 30)).toEqual([3, 1]);
    expect(pixelAt([-100, 30, -60, 50], 4, 2, -101, 40)).toBeUndefined();
  });

  it("applies scale and offset, and gives null for nodata", () => {
    expect(physicalValue(100, { scale: 0.5, offset: -10 }, null)).toBe(40);
    expect(physicalValue(255, {}, 255)).toBeNull();
    expect(physicalValue(9, { nodata: 9 }, null)).toBeNull();
    expect(physicalValue(NaN, {}, null)).toBeNull();
  });

  it("projects lon/lat to Web Mercator", () => {
    const [x, y] = toMercator(-77, 39);
    expect(x).toBeCloseTo(-8571600, -2);
    expect(y).toBeCloseTo(4721671, -2);
  });

  it("reads a value from a GeoTIFF through the app's fetch", async () => {
    const { fn, log } = rangeFetch({ "https://x/a.tif": tinyTiff() });
    expect(await sampleCogAt("https://x/a.tif", -75, 45, { scale: 2, offset: 1 }, fn)).toBe(2 * 2 + 1);
    // Only byte ranges, never the whole file.
    expect(log.length).toBeGreaterThan(0);
    expect(log.every((l) => !l.endsWith(" all"))).toBe(true);
    expect(await sampleCogAt("https://x/a.tif", -65, 35, {}, fn)).toBeNull(); // the nodata pixel
    expect(await sampleCogAt("https://x/a.tif", 10, 10, {}, fn)).toBeNull(); // off the image
  });

  it("reads a series in time order and keeps going past a missing file", async () => {
    const { fn } = rangeFetch({ "https://x/t0.tif": tinyTiff(0), "https://x/t2.tif": tinyTiff(10) });
    const hrefs = new Map([
      ["2026-01-01T02:00:00.000Z", "https://x/t2.tif"],
      ["2026-01-01T00:00:00.000Z", "https://x/t0.tif"],
      ["2026-01-01T01:00:00.000Z", "https://x/missing.tif"],
    ]);
    const out = await samplePointSeries(hrefs, -85, 35, {}, fn);
    expect(out).toEqual([
      { time: "2026-01-01T00:00:00.000Z", value: 5 },
      { time: "2026-01-01T01:00:00.000Z", value: null },
      { time: "2026-01-01T02:00:00.000Z", value: 15 },
    ]);
  });
});
