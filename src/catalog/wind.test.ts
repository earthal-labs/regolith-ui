import { writeArrayBuffer } from "geotiff";
import { describe, expect, it } from "vitest";
import { buildStrips, gridBox, intersect, PIXELS_PER_MPS, TRAIL, VERTS_PER_PARTICLE, WindParticles, type MercBox } from "../components/windParticles";
import type { PortolanAsset, PortolanItem } from "./types";
import { bandInfo, decodeWindFrame, sampleWind, toMetresPerSecond, windDrawable, windOf, windRamp, type WindGrid } from "./wind";

const asset = (key: string, raw: Record<string, unknown>, href = `https://x/${key}.tif`): PortolanAsset =>
  ({ key, href, type: "image/tiff; application=geotiff", roles: ["data"], raw: { href, ...raw } }) as PortolanAsset;
const item = (id: string, assets: PortolanAsset[], start = "2026-12-09T00:00:00.000Z"): PortolanItem => ({
  id,
  url: `https://x/${id}.json`,
  start,
  assets,
  raw: {},
});

// The weather app's shape: one 3-band uint8 COG per step, u, v, gust, mph, nodata 255.
const band = (min: number, max: number, extra: Record<string, unknown> = {}) => ({
  nodata: 255,
  scale: (max - min) / 254,
  offset: min,
  unit: "mph",
  statistics: { minimum: min, maximum: max },
  ...extra,
});
const windAsset = asset("wind", {
  "raster:bands": [band(-60, 60), band(-60, 60), band(0, 80, { "render:colormap_name": "plasma", "render:rescale": [0, 70] })],
});
const spec3 = { u: { asset: "wind", band: 1 }, v: { asset: "wind", band: 2 }, color: { asset: "wind", band: 3 } };

describe("regolith:wind", () => {
  it("reads asset keys and band refs, and drops what it can't use", () => {
    expect(windOf({ raw: {} })).toBeUndefined();
    expect(windOf({ raw: { "regolith:wind": { u: "u10" } } })).toBeUndefined();
    expect(windOf({ raw: { "regolith:wind": { u: "u10", v: "v10" } } })).toEqual({
      u: { asset: "u10", band: 1 },
      v: { asset: "v10", band: 1 },
      color: undefined,
      rescale: undefined,
      colormap: undefined,
      style: "field",
    });
    const w = windOf({ raw: { "regolith:wind": { ...spec3, rescale: [0, 40], colormap: "nope", style: "streaks" } } })!;
    expect(w.color).toEqual({ asset: "wind", band: 3 });
    expect(w.rescale).toEqual([0, 40]);
    expect(w.colormap).toBeUndefined();
    expect(w.style).toBe("streaks");
    expect(windOf({ raw: { "regolith:wind": { u: { asset: "w", band: 0 }, v: "v" } } })).toBeUndefined();
  });

  it("reads each band's own scale, unit and colours, falling back to the asset's", () => {
    const g = bandInfo(windAsset, 3);
    expect(g).toMatchObject({ offset: 0, nodata: 255, unit: "mph", min: 0, max: 70, colormap: "plasma" });
    expect(bandInfo(windAsset, 1)).toMatchObject({ offset: -60, min: -60, max: 60, colormap: undefined });
    const assetLevel = asset("w", {
      "render:colormap_name": "viridis",
      "render:rescale": [
        [-5, 5],
        [0, 9],
      ],
      "raster:bands": [{}, {}],
    });
    expect(bandInfo(assetLevel, 2)).toMatchObject({ min: 0, max: 9, colormap: "viridis", scale: 1, offset: 0 });
  });

  it("converts common wind units to m/s", () => {
    expect(toMetresPerSecond("m/s")).toBe(1);
    expect(toMetresPerSecond(undefined)).toBe(1);
    expect(toMetresPerSecond("mph")).toBeCloseTo(0.44704);
    expect(toMetresPerSecond("kt")).toBeCloseTo(0.514444);
    expect(toMetresPerSecond("km/h")).toBeCloseTo(0.27778, 4);
  });

  it("colours by the colour band, or by speed from 0 to the largest u or v", () => {
    const steps = [item("a", [windAsset])];
    expect(windRamp(windOf({ raw: { "regolith:wind": spec3 } })!, steps)).toEqual({ colormap: "plasma", min: 0, max: 70, unit: "mph" });
    const speed = windRamp(windOf({ raw: { "regolith:wind": { u: spec3.u, v: spec3.v } } })!, steps)!;
    expect(speed).toEqual({ colormap: "turbo", min: 0, max: 60, unit: "mph" });
    const fixed = windRamp(windOf({ raw: { "regolith:wind": { u: spec3.u, v: spec3.v, rescale: [0, 45], colormap: "viridis" } } })!, steps)!;
    expect(fixed).toMatchObject({ colormap: "viridis", min: 0, max: 45 });
    expect(windDrawable(windOf({ raw: { "regolith:wind": { u: "u", v: "v" } } })!, steps)).toBe(false);
  });

  it("overlay style ignores the colour band, so streaks need only u and v", () => {
    const overlay = windOf({ raw: { "regolith:wind": { ...spec3, color: { asset: "gust", band: 1 }, style: "overlay" } } })!;
    expect(overlay.style).toBe("overlay");
    expect(overlay.color).toBeUndefined();
    // The items have no "gust" asset, which would stop a "field" layer drawing.
    const steps = [item("a", [windAsset])];
    expect(windDrawable(overlay, steps)).toBe(true);
    expect(windDrawable({ ...overlay, style: "field", color: { asset: "gust", band: 1 } }, steps)).toBe(false);
    expect(windRamp(overlay, steps)).toMatchObject({ min: 0, max: 60 });
    expect(windOf({ raw: { "regolith:wind": { ...spec3, style: "nope" } } })!.style).toBe("field");
  });
});

const HALF = 20037508.342789244;
function grid(u: number[], v: number[], width: number, height: number, nodata?: number): WindGrid {
  return {
    width,
    height,
    bounds: [-HALF, -HALF, HALF, HALF],
    u: { values: u, scale: 1, offset: 0, nodata },
    v: { values: v, scale: 1, offset: 0, nodata },
    toMps: 1,
  };
}

describe("sampling wind", () => {
  it("interpolates between pixel centres and reports nothing next to nodata or off the grid", () => {
    // 2x1 grid over the world: u 0 on the west half, 10 on the east.
    const g = grid([0, 10], [5, 5], 2, 1);
    expect(sampleWind(g, 0.25, 0.5)).toEqual([0, 5]);
    expect(sampleWind(g, 0.5, 0.5)).toEqual([5, 5]);
    expect(sampleWind(g, 0.75, 0.5)).toEqual([10, 5]);
    expect(sampleWind(g, 1.2, 0.5)).toBeUndefined();
    expect(sampleWind(grid([0, 255], [5, 5], 2, 1, 255), 0.5, 0.5)).toBeUndefined();
  });

  it("decodes u, v and gust from one 3-band COG in one request, converting mph", async () => {
    const W = 4;
    const H = 2;
    const pixels: number[] = [];
    for (let i = 0; i < W * H; i++) pixels.push(127 + 20, 127, i === 0 ? 255 : 100);
    const tiff = writeArrayBuffer(pixels, {
      width: W,
      height: H,
      BitsPerSample: [8, 8, 8],
      SampleFormat: [1, 1, 1],
      PhotometricInterpretation: 1,
      ExtraSamples: [0, 0],
      ModelPixelScale: [1000, 1000, 0],
      ModelTiepoint: [0, 0, 0, 0, 2000, 0],
      GTModelTypeGeoKey: 1,
      GTRasterTypeGeoKey: 1,
      ProjectedCSTypeGeoKey: 3857,
    });
    let requests = 0;
    const fetchFn = (async () => {
      requests++;
      return new Response(tiff);
    }) as unknown as typeof fetch;
    const spec = windOf({ raw: { "regolith:wind": spec3 } })!;
    const steps = [item("a", [windAsset])];
    const frame = await decodeWindFrame(steps[0]!, spec, windRamp(spec, steps)!, fetchFn);
    expect(requests).toBe(1);
    expect(frame.grid.width).toBe(4);
    expect(frame.grid.bounds).toEqual([0, 0, 4000, 2000]);
    const mx = (x: number) => (x + HALF) / (2 * HALF);
    const my = (y: number) => (HALF - y) / (2 * HALF);
    const [u, v] = sampleWind(frame.grid, mx(2000), my(1000))!;
    // 20 levels of 120/254 mph east, about 4.2 m/s; v about 0.
    expect(u).toBeCloseTo(20 * (120 / 254) * 0.44704 + 0.0, 3);
    expect(Math.abs(v)).toBeLessThan(0.3);
    // Gust band: pixel 0 is nodata (no coverage), the rest coloured.
    expect(frame.field!.data[1]).toBe(0);
    expect(frame.field!.data[3]).toBe(255);
    // Streaks style skips the field.
    const streaks = await decodeWindFrame(steps[0]!, { ...spec, style: "streaks" }, windRamp(spec, steps)!, fetchFn);
    expect(streaks.field).toBeUndefined();
    const overlay = await decodeWindFrame(steps[0]!, { ...spec, color: undefined, style: "overlay" }, windRamp(spec, steps)!, fetchFn);
    expect(overlay.field).toBeUndefined();
    expect(overlay.grid.width).toBe(frame.grid.width);
  });
});

describe("wind particles", () => {
  const world: MercBox = [0, 0, 1, 1];
  const east = () => [10, 0] as [number, number];

  it("moves particles with the wind at a fixed screen speed whatever the zoom", () => {
    let r = 0;
    const p = new WindParticles(1, () => ((r += 0.37), r % 1));
    p.spawn(0, [0.4, 0.4, 0.6, 0.6]);
    p.life[0] = 100;
    const x0 = p.hist[p.head * 2]!;
    const pxPerUnit = 512 * 2 ** 5;
    p.step(1, world, pxPerUnit, east);
    const x1 = p.hist[p.head * 2]!;
    expect((x1 - x0) * pxPerUnit).toBeCloseTo(10 * PIXELS_PER_MPS, 3);
    // North wind moves up the screen (y down).
    const y = p.hist[p.head * 2 + 1]!;
    p.step(1, world, pxPerUnit, () => [0, 10]);
    expect(p.hist[p.head * 2 + 1]!).toBeLessThan(y);
    expect(p.speed[0]).toBe(10);
  });

  it("starts particles again when they leave the view, the data or their life", () => {
    const p = new WindParticles(3, () => 0.5);
    p.scatter([0.4, 0.4, 0.6, 0.6]);
    p.life.fill(100);
    p.age.fill(0);
    // Out of view: moved back to the view's middle.
    p.step(0.01, [0.9, 0.9, 1, 1], 512, east);
    expect(p.hist[p.head * 2]!).toBeCloseTo(0.95);
    // No data: respawned, not moved.
    p.step(0.01, [0.9, 0.9, 1, 1], 512, () => undefined);
    expect(p.speed[0]).toBe(0);
    // No view at all: parked.
    p.step(0.01, null, 512, east);
    expect(Number.isNaN(p.speed[0]!)).toBe(true);
    p.resize(5);
    expect(p.count).toBe(5);
    expect(p.speed.length).toBe(5);
  });

  it("draws trails as one strip that fades from tail to head", () => {
    const p = new WindParticles(2, () => 0.5);
    p.scatter([0.5, 0.5, 0.5001, 0.5001]);
    p.life.fill(100);
    p.age.fill(0);
    for (let k = 0; k < TRAIL; k++) p.step(0.1, world, 512, east);
    // Identity-ish matrix: x, y straight to clip space (column-major).
    const m = [2, 0, 0, 0, 0, -2, 0, 0, 0, 0, 1, 0, -1, 1, 0, 1];
    const out = new Float32Array(2 * VERTS_PER_PARTICLE * 4);
    const n = buildStrips(p, m, [1000, 1000], 2, [0, 20], out);
    expect(n).toBe(VERTS_PER_PARTICLE * 2 - 1);
    // First particle: tail alpha 0, head brightest; level 10 of 20.
    expect(out[2]).toBe(0);
    expect(out[(TRAIL * 2 - 1) * 4 + 2]).toBeGreaterThan(0.6);
    expect(out[3]).toBeCloseTo(0.5);
    // Width: the two vertices of a point are 2 px apart.
    const dy = (out[5]! - out[1]!) * 500;
    expect(Math.abs(dy)).toBeCloseTo(2, 3);
  });

  it("works out where the view and the data overlap", () => {
    expect(intersect([0, 0, 0.5, 0.5], [0.25, 0.25, 1, 1])).toEqual([0.25, 0.25, 0.5, 0.5]);
    expect(intersect([0, 0, 0.1, 0.1], [0.5, 0.5, 1, 1])).toBeNull();
    expect(gridBox([-HALF, -HALF, HALF, HALF])).toEqual([0, 0, 1, 1]);
  });
});

describe("wind on a 2 km national grid", () => {
  it("samples without allocating, matching sampleWind", async () => {
    const { sampleWind, sampleWindInto } = await import("./wind");
    const W = 64;
    const H = 32;
    const u = new Uint8Array(W * H).map((_, i) => (i * 7) % 250);
    const v = new Uint8Array(W * H).map((_, i) => (i * 13) % 250);
    u[5 * W + 5] = 255;
    const grid = {
      width: W,
      height: H,
      bounds: [-1e6, -5e5, 1e6, 5e5] as [number, number, number, number],
      toMps: 0.44704,
      u: { values: u, scale: 0.5, offset: -60, nodata: 255 },
      v: { values: v, scale: 0.5, offset: -60, nodata: 255 },
    };
    const out: [number, number] = [0, 0];
    for (let k = 0; k < 400; k++) {
      const x = 0.47 + (k % 20) * 0.003;
      const y = 0.485 + Math.floor(k / 20) * 0.0015;
      const want = sampleWind(grid, x, y);
      const got = sampleWindInto(grid, x, y, out);
      expect(got).toBe(!!want);
      if (want) {
        expect(out[0]).toBeCloseTo(want[0], 9);
        expect(out[1]).toBeCloseTo(want[1], 9);
      }
    }
  });

  it("reads the overview nearest 1024 px across, so a 2400 px grid isn't decoded whole", async () => {
    const { WIND_MAX_WIDTH } = await import("./wind");
    const { overviewFor } = await import("./rasterFrames");
    const windImage = <I extends { getWidth(): number; getSamplesPerPixel(): number }>(
      t: { getImageCount(): Promise<number>; getImage(i: number): Promise<I> },
      f: I,
    ) => overviewFor(t, f, WIND_MAX_WIDTH);
    const image = (w: number, bands = 2) => ({ getWidth: () => w, getHeight: () => Math.round(w / 1.8), getSamplesPerPixel: () => bands });
    const tiff = (widths: number[]) => ({ getImageCount: async () => widths.length, getImage: async (i: number) => image(widths[i]!) });
    expect(WIND_MAX_WIDTH).toBe(1024);
    const full = image(2400);
    expect((await windImage(tiff([2400, 1200, 600, 300]), full)).getWidth()).toBe(1200);
    // No overviews, or none wide enough: the full image.
    expect((await windImage(tiff([2400]), full)).getWidth()).toBe(2400);
    expect((await windImage(tiff([960, 480]), image(960))).getWidth()).toBe(960);
  });
});
