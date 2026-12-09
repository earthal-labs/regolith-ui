import { describe, expect, it } from "vitest";
import { zoomFade } from "../components/animatedRaster";
import { frameLevels } from "./rasterFrames";
import { shortDay, shortTime, stepIndexAt, timeScale, timeTicks } from "./time";
import { animationOf, inZoomRange, narrowLayerZoom, zoomRange } from "./zoom";
import type { LayerSpecification } from "maplibre-gl";

const now = new Date("2026-12-09T15:00:00Z");

describe("short time labels", () => {
  it("tells daily data from hourly steps", () => {
    expect(timeScale(["2026-12-08T00:00:00Z", "2026-12-09T00:00:00Z"])).toBe("date");
    expect(timeScale(["2026-12-09"])).toBe("date");
    expect(timeScale(["2026-12-08T00:00:00Z", "2026-12-08T03:00:00Z"])).toBe("hour");
  });

  it("names days relative to today, then weekdays, then dates", () => {
    const o = { now, timeZone: "UTC" };
    expect(shortDay("2026-12-09T00:00:00Z", o)).toBe("Today");
    expect(shortDay("2026-12-10T00:00:00Z", o)).toBe("Tomorrow");
    expect(shortDay("2026-12-08T00:00:00Z", o)).toBe("Yesterday");
    expect(shortDay("2026-12-12T00:00:00Z", { ...o, locale: "en-US" })).toBe("Sat");
    expect(shortDay("2026-12-25T00:00:00Z", { ...o, locale: "en-US" })).toBe("Dec 25");
    expect(shortDay("1999-03-04T00:00:00Z", { ...o, locale: "en-US" })).toBe("Mar 4, 1999");
  });

  it("adds a short hour for hourly steps, in the given zone", () => {
    expect(shortTime("2026-12-09T15:00:00Z", { now, timeZone: "UTC", locale: "en-US" })).toBe("Today 3 PM");
    // 02:00 UTC on the 10th is still the 9th in New York.
    expect(shortTime("2026-12-10T02:00:00Z", { now, timeZone: "America/New_York", locale: "en-US" })).toBe("Today 9 PM");
  });

  it("puts one tick per day under hourly steps", () => {
    const hours = Array.from({ length: 48 }, (_, h) => new Date(Date.UTC(2026, 11, 9, h)).toISOString());
    expect(timeTicks(hours, { now, timeZone: "UTC" })).toEqual([
      { index: 0, label: "Today" },
      { index: 24, label: "Tomorrow" },
    ]);
  });

  it("shows the day that contains an hour for daily tables", () => {
    const days = ["2026-12-08T00:00:00Z", "2026-12-09T00:00:00Z", "2026-12-10T00:00:00Z"];
    expect(stepIndexAt(days, "2026-12-09T20:00:00Z")).toBe(1);
    expect(stepIndexAt(["2026-12-09T00:00:00Z", "2026-12-09T06:00:00Z"], "2026-12-09T04:00:00Z")).toBe(1);
  });
});

describe("zoom ranges and animation", () => {
  const raw = (r: Record<string, unknown>) => ({ raw: r });
  it("reads regolith:zoom and regolith:animate", () => {
    expect(zoomRange(raw({ "regolith:zoom": { max: 6 } }))).toEqual({ min: undefined, max: 6 });
    expect(zoomRange(raw({}))).toEqual({});
    expect(inZoomRange(5.9, { max: 6 })).toBe(true);
    expect(inZoomRange(6, { max: 6 })).toBe(false);
    expect(animationOf(raw({ "regolith:animate": true }))).toEqual({ interval: 200 });
    expect(animationOf(raw({ "regolith:animate": { interval: 400 } }))).toEqual({ interval: 400 });
    expect(animationOf(raw({}))).toBeUndefined();
  });

  it("narrows a layer's own zoom range", () => {
    const layer = { id: "a", type: "fill", source: "s", minzoom: 2 } as LayerSpecification;
    expect(narrowLayerZoom(layer, { min: 5.2 })).toMatchObject({ minzoom: 5.2 });
    expect(narrowLayerZoom(layer, { max: 6 })).toMatchObject({ minzoom: 2, maxzoom: 6 });
    expect(narrowLayerZoom(layer, {})).toBe(layer);
  });

  it("fades the animated layer out over the last zoom level", () => {
    expect(zoomFade(4, { max: 6 })).toBe(1);
    expect(zoomFade(5.6, { max: 6 })).toBeCloseTo(0.5);
    expect(zoomFade(6, { max: 6 })).toBe(0);
  });
});

describe("raster frames", () => {
  it("maps values onto the ramp with coverage, leaving nodata and NaN empty", () => {
    const out = frameLevels([0, 127, 254, 255, NaN], { colormap: "viridis", min: -20, max: 120, nodata: 255, scale: 140 / 254, offset: -20 });
    expect([...out]).toEqual([0, 255, 128, 255, 255, 255, 0, 0, 0, 0]);
  });
});

describe("animated frames", () => {
  it("keys frames by normalised time, so item datetimes without milliseconds still match the slider", async () => {
    const { frameHrefs } = await import("../components/AnimatedRasterLayer");
    const { itemTimes } = await import("./time");
    const item = {
      id: "t",
      start: "2026-12-08T19:00:00Z",
      raw: {},
      assets: [
        { key: "thumbnail", href: "https://x.test/t.jpg", type: "image/jpeg", roles: ["thumbnail"], raw: { href: "x" } },
        {
          key: "data",
          href: "https://x.test/t.tif",
          type: "image/tiff; application=geotiff; profile=cloud-optimized",
          roles: ["data"],
          projCode: "EPSG:3857",
          raw: { href: "x", bands: [{ nodata: 255, statistics: { minimum: 0, maximum: 100 } }] },
        },
      ],
    } as unknown as import("./types").PortolanItem;
    const hrefs = frameHrefs([item]);
    expect(hrefs.get(itemTimes([item])[0]!)).toBe("https://x.test/t.tif");
  });
});
