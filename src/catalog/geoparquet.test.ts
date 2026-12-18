// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { geojsonToWkb, parquetWriteBuffer } from "hyparquet-writer";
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

  it("projects coordinates from the file's CRS to lon/lat, and leaves lon/lat files alone", async () => {
    const point = (x: number, y: number) => geojsonToWkb({ type: "Point", coordinates: [x, y] });
    const write = (crs: unknown, x: number, y: number) =>
      parquetWriteBuffer({
        columnData: [
          { name: "geometry", data: [point(x, y)], type: "BYTE_ARRAY" },
          { name: "name", data: ["a"], type: "STRING" },
        ],
        kvMetadata: [
          {
            key: "geo",
            value: JSON.stringify({
              version: "1.1.0",
              primary_column: "geometry",
              columns: { geometry: { encoding: "WKB", geometry_types: ["Point"], ...(crs === undefined ? {} : { crs }) } },
            }),
          },
        ],
      });
    const serve = (buf: ArrayBuffer) =>
      vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
        const range = new Headers(init?.headers).get("range");
        if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-length": String(buf.byteLength) } });
        if (range) {
          const [a, b] = range.replace("bytes=", "").split("-").map(Number);
          return new Response(buf.slice(a!, b! + 1), { status: 206 });
        }
        return new Response(buf, { status: 200 });
      });
    // UTM zone 33N as PROJJSON (GeoParquet's form), point at 15 °E 50 °N.
    const utm = {
      type: "ProjectedCRS",
      name: "WGS 84 / UTM zone 33N",
      base_crs: {
        name: "WGS 84",
        datum: {
          type: "GeodeticReferenceFrame",
          name: "World Geodetic System 1984",
          ellipsoid: { name: "WGS 84", semi_major_axis: 6378137, inverse_flattening: 298.257223563 },
        },
      },
      conversion: {
        name: "UTM zone 33N",
        method: { name: "Transverse Mercator" },
        parameters: [
          { name: "Latitude of natural origin", value: 0, unit: "degree" },
          { name: "Longitude of natural origin", value: 15, unit: "degree" },
          { name: "Scale factor at natural origin", value: 0.9996, unit: "unity" },
          { name: "False easting", value: 500000, unit: "metre" },
          { name: "False northing", value: 0, unit: "metre" },
        ],
      },
      id: { authority: "EPSG", code: 32633 },
    };
    serve(write(utm, 500000, 5538630.703));
    const projected = await readGeoParquet("https://x.test/utm.parquet");
    const [lon, lat] = (projected.features[0]!.geometry as { coordinates: number[] }).coordinates;
    expect(lon).toBeCloseTo(15, 6);
    expect(lat).toBeCloseTo(50, 6);
    expect(projected.features[0]!.properties).toEqual({ name: "a" });
    serve(write(undefined, 7.5, 46.9));
    const plain = await readGeoParquet("https://x.test/lonlat.parquet");
    expect((plain.features[0]!.geometry as { coordinates: number[] }).coordinates).toEqual([7.5, 46.9]);
  });
});
