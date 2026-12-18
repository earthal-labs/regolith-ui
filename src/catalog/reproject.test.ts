// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { writeArrayBuffer } from "geotiff";
import { crsConverter, knownCrs } from "./crs";
import { colorWarped, warpCog, warpGrid, warpIndices, type SourceRaster } from "./reproject";

afterEach(() => vi.unstubAllGlobals());

// A 200 x 100 km raster in UTM zone 33N, 1 km pixels.
const utmSource = (bands: number[][] = [Array.from({ length: 200 * 100 }, (_, i) => i % 200)]): SourceRaster => ({
  width: 200,
  height: 100,
  bounds: [400000, 5500000, 600000, 5600000],
  bands,
  nodata: null,
});

describe("warping to Web Mercator", () => {
  it("covers the raster's projected extent, keeping its shape", async () => {
    const utm = await crsConverter(knownCrs("EPSG:32633")!);
    const grid = warpGrid(utmSource(), utm);
    const [tl, , br] = grid.corners;
    // About 13.6 to 16.4 °E and 49.6 to 50.6 °N.
    expect(tl[0]).toBeGreaterThan(13.5);
    expect(tl[0]).toBeLessThan(13.7);
    expect(br[0]).toBeGreaterThan(16.3);
    expect(br[0]).toBeLessThan(16.5);
    expect(tl[1]).toBeGreaterThan(50.5);
    expect(br[1]).toBeLessThan(49.7);
    expect(Math.max(grid.width, grid.height)).toBe(200);
  });

  it("interpolates between exact projections without visible error", async () => {
    const utm = await crsConverter(knownCrs("EPSG:32633")!);
    const source = utmSource();
    const grid = warpGrid(source, utm);
    const fast = warpIndices(source, grid, utm);
    const exact = warpIndices(source, grid, utm, 1);
    let same = 0;
    let off = 0;
    for (let i = 0; i < fast.length; i++) {
      if (fast[i] === exact[i]) same++;
      else if (fast[i]! >= 0 && exact[i]! >= 0 && Math.abs((fast[i]! % 200) - (exact[i]! % 200)) > 1) off++;
    }
    // Differences are only on pixel boundaries (one pixel over), never further.
    expect(same / fast.length).toBeGreaterThan(0.99);
    expect(off).toBe(0);
    // The rotated UTM rectangle leaves corners of the Web Mercator box empty.
    expect(fast[0]).toBe(-1);
    // North stays up and west stays left: the middle of the top row shows the source's first rows, and so on.
    const at = (col: number, row: number) => fast[row * grid.width + col]!;
    const mid = Math.floor(grid.width / 2);
    const midRow = Math.floor(grid.height / 2);
    expect(Math.floor(at(mid, 1) / 200)).toBeLessThan(5);
    expect(Math.floor(at(mid, grid.height - 2) / 200)).toBeGreaterThan(95);
    expect(at(3, midRow) % 200).toBeLessThan(10);
    expect(at(grid.width - 4, midRow) % 200).toBeGreaterThan(190);
  });

  it("colours by ramp, palette, own RGB, or a grey stretch, with nodata transparent", () => {
    const indices = Int32Array.from([0, 1, 2, -1]);
    const one = (values: number[], extra: Partial<SourceRaster> = {}): SourceRaster => ({
      width: 4,
      height: 1,
      bounds: [0, 0, 4, 1],
      bands: [values],
      nodata: 9,
      ...extra,
    });
    const ramp = colorWarped(one([0, 10, 9]), indices, { colormap: "greys", min: 0, max: 10 });
    expect([...ramp]).toEqual([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0]);
    const palette = new Uint16Array(3 * 2);
    palette.set([65535, 0], 0); // reds
    palette.set([0, 65535], 2); // greens
    const pal = colorWarped(one([0, 1, 9], { colorMap: palette }), indices);
    expect([...pal.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    expect(pal[11]).toBe(0);
    const rgb = colorWarped(
      {
        width: 4,
        height: 1,
        bounds: [0, 0, 4, 1],
        bands: [
          [10, 20, 30],
          [40, 50, 60],
          [70, 80, 90],
        ],
        nodata: null,
      },
      indices,
    );
    expect([...rgb.slice(0, 4)]).toEqual([10, 40, 70, 255]);
    expect(rgb[15]).toBe(0);
    const grey = colorWarped(one([100, 200, 9], { nodata: 9 }), indices);
    expect(grey[0]).toBe(0);
    expect(grey[4]).toBe(255);
    expect(grey[11]).toBe(0);
  });

  const serveUtmTiff = (ranges: string[] = []) => {
    const width = 64;
    const height = 32;
    const values = Uint8Array.from({ length: width * height }, (_, i) => (i % width) * 4);
    const buffer = writeArrayBuffer(values, {
      width,
      height,
      ModelPixelScale: [1000, 1000, 0],
      ModelTiepoint: [0, 0, 0, 400000, 5600000, 0],
      ProjectedCSTypeGeoKey: 32633,
      GTModelTypeGeoKey: 1,
    });
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      const range = new Headers(init?.headers).get("range");
      if (!range) return new Response(buffer, { status: 200 });
      ranges.push(range);
      const [a, b] = range.replace("bytes=", "").split("-").map(Number);
      return new Response(buffer.slice(a!, Math.min(b! + 1, buffer.byteLength)), {
        status: 206,
        headers: { "content-range": `bytes ${a}-${Math.min(b!, buffer.byteLength - 1)}/${buffer.byteLength}` },
      });
    });
  };

  it("reads a GeoTIFF over range requests and warps it", async () => {
    const ranges: string[] = [];
    serveUtmTiff(ranges);
    const warped = await warpCog("https://x.test/utm.tif", knownCrs("EPSG:32633")!);
    expect(ranges.length).toBeGreaterThan(0);
    expect(warped.source.bounds).toEqual([400000, 5568000, 464000, 5600000]);
    expect(warped.fullWidth).toBe(64);
    const rgba = colorWarped(warped.source, warped.indices, { colormap: "greys", min: 0, max: 255 });
    // Some pixels drawn, the empty corners transparent.
    const drawn = rgba.filter((_, i) => i % 4 === 3 && rgba[i] === 255).length;
    expect(drawn).toBeGreaterThan(warped.grid.width * warped.grid.height * 0.8);
    expect(rgba[3]).toBe(0);
  });

  it("refuses a file too big to read whole when it has no small enough overview", async () => {
    serveUtmTiff();
    await expect(warpCog("https://x.test/utm.tif", knownCrs("EPSG:32633")!, { maxReadPixels: 1000 })).rejects.toThrow("add overviews");
  });
});
