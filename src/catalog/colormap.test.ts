import { describe, expect, it } from "vitest";
import { colormapColors, itemsRamp, rampColorFunction, rampLegend, rasterRamp } from "./colormap";
import { renderPath } from "./render";
import type { PortolanAsset, PortolanCollection, PortolanItem } from "./types";

const cog = (raw: Record<string, unknown>, roles = ["data"]): PortolanAsset => ({
  key: "data",
  href: "https://x.test/t.tif",
  type: "image/tiff; application=geotiff; profile=cloud-optimized",
  roles,
  projCode: "EPSG:3857",
  raw: { href: "https://x.test/t.tif", ...raw },
});

const band = (min: number, max: number) => ({ bands: [{ nodata: -9999, statistics: { minimum: min, maximum: max } }], "render:colormap_name": "plasma" });

describe("raster ramps", () => {
  it("reads band statistics, nodata and colormap from a single-band data COG", () => {
    expect(rasterRamp(cog(band(2, 20)))).toMatchObject({ colormap: "plasma", min: 2, max: 20, nodata: -9999 });
  });

  it("leaves visual, multi-band and unknown-range COGs alone", () => {
    expect(rasterRamp(cog(band(2, 20), ["visual"]))).toBeUndefined();
    expect(rasterRamp(cog({ bands: [{}, {}, {}] }))).toBeUndefined();
    expect(rasterRamp(cog({ bands: [{}] }))).toBeUndefined();
  });

  it("prefers render:rescale and falls back to viridis for unknown names", () => {
    expect(rasterRamp(cog({ ...band(2, 20), "render:rescale": [[0, 30]], "render:colormap_name": "nope" }))).toMatchObject({
      min: 0,
      max: 30,
      colormap: "viridis",
    });
    expect(colormapColors("Viridis_r")![0]).toBe("#fde725");
  });

  it("uses one range across a time series", () => {
    const item = (min: number, max: number) => ({ id: String(min), url: "", raw: {}, assets: [cog(band(min, max))] }) as PortolanItem;
    expect(itemsRamp([item(2, 20), item(-5, 12)])).toMatchObject({ min: -5, max: 20 });
  });

  it("colours pixels along the ramp and makes nodata and NaN transparent", () => {
    const ramp = rasterRamp(cog(band(0, 10)))!;
    const color = new Uint8ClampedArray(4);
    const paint = rampColorFunction(ramp);
    paint([10], color);
    expect([...color]).toEqual([240, 249, 33, 255]);
    paint([-9999], color);
    expect(color[3]).toBe(0);
    paint([NaN], color);
    expect(color[3]).toBe(0);
    expect(rampLegend(ramp).map((s) => s.value)).toEqual([0, 2.5, 5, 7.5, 10]);
  });
});

describe("renderPath", () => {
  it("draws a collection with drawable files only on its items from the items", () => {
    const c = { id: "t", assets: [], columns: [], raw: {}, itemLinks: ["./a.json"] } as unknown as PortolanCollection;
    expect(renderPath(c).kind).toBe("items");
  });
});
