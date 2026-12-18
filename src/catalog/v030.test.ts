import { describe, expect, it } from "vitest";
import { zoomFade } from "../components/animatedRaster";
import { frameLevels } from "./rasterFrames";
import { canonicalTimes, fitTicks, shortDay, shortTime, stepIndexAt, timeScale, timeTicks, toInstant } from "./time";
import { animationOf, inZoomRange, narrowLayerZoom, zoomRange } from "./zoom";
import type { LayerSpecification } from "maplibre-gl";

const now = new Date("2026-12-09T15:00:00Z");

describe("short time labels", () => {
  it("tells daily data from hourly steps", () => {
    expect(timeScale(["2026-12-08T00:00:00Z", "2026-12-09T00:00:00Z"])).toBe("date");
    expect(timeScale(["2026-12-09"])).toBe("date");
    expect(timeScale(["2026-12-08T00:00:00Z", "2026-12-08T03:00:00Z"])).toBe("hour");
  });

  it("labels days in one form: weekday and date, adding the month or year only when needed", () => {
    const o = { now, timeZone: "UTC" };
    expect(shortDay("2026-12-09T00:00:00Z", o)).toBe("Wed 9");
    expect(shortDay("2026-12-10T00:00:00Z", o)).toBe("Thu 10");
    expect(shortDay("2026-12-25T00:00:00Z", o)).toBe("Fri 25");
    expect(shortDay("2026-12-25T00:00:00Z", { ...o, withMonth: true })).toBe("Fri Dec 25");
    expect(shortDay("1999-03-04T00:00:00Z", o)).toBe("Thu Mar 4, 1999");
  });

  it("adds a short hour for hourly steps, in the given zone", () => {
    expect(shortTime("2026-12-09T15:00:00Z", { now, timeZone: "UTC" })).toBe("Wed 9, 3 PM");
    // 02:00 UTC on the 10th is still the 9th in New York.
    expect(shortTime("2026-12-10T02:00:00Z", { now, timeZone: "America/New_York" })).toBe("Wed 9, 9 PM");
  });

  it("keeps the same parts in other languages, in each language's own order", () => {
    const o = { now, timeZone: "UTC" };
    expect(shortDay("2026-12-09T00:00:00Z", { ...o, locale: "de" })).toBe("Mi., 9.");
    expect(shortDay("2026-12-25T00:00:00Z", { ...o, locale: "ja", withMonth: true })).toBe("12月25日(金)");
    expect(shortDay("1999-03-04T00:00:00Z", { ...o, locale: "zh" })).toBe("1999年3月4日周四");
    // No comma between a date and its time in Chinese and Japanese; Arabic uses its own comma.
    expect(shortTime("2026-12-09T15:00:00Z", { ...o, locale: "ja" })).toBe("9日(水) 15時");
    expect(shortTime("2026-12-09T15:00:00Z", { ...o, locale: "ar" })).toContain("\u060c 3");
    // A language that writes a bare number for the hour gets the minutes, so "15" can't be read as a day.
    expect(shortTime("2026-12-09T15:00:00Z", { ...o, locale: "es" })).toBe("mié 9, 15:00");
    expect(shortTime("2026-12-09T15:00:00Z", { ...o, locale: "pt" })).toBe("qua., 9, 15:00");
  });

  it("gives wide scripts the room they need on the slider", () => {
    const days = Array.from({ length: 10 }, (_, i) => `2026-12-${String(9 + i).padStart(2, "0")}T00:00:00Z`);
    const latin = fitTicks(timeTicks(days, { now, locale: "en" }), days.length, 420).length;
    const cjk = fitTicks(timeTicks(days, { now, locale: "ja" }), days.length, 420).length;
    expect(cjk).toBeLessThanOrEqual(latin);
    expect(cjk).toBeGreaterThan(0);
  });

  it("offers one tick per day under hourly steps, and fits them without overlap", () => {
    // 3 hours of the 8th, then two full days.
    const hours = Array.from({ length: 51 }, (_, h) => new Date(Date.UTC(2026, 11, 8, 21 + h)).toISOString());
    const ticks = timeTicks(hours, { now, timeZone: "UTC" });
    expect(ticks.map((t) => t.label)).toEqual(["Tue 8", "Wed 9", "Thu 10"]);
    // The partial first day is shorter than its label: it sits at the left edge because there is room beside "Wed 9".
    const fitted = fitTicks(ticks, hours.length, 280);
    expect(fitted.map((t) => t.label)).toEqual(["Tue 8", "Wed 9", "Thu 10"]);
    expect(fitted[0]!.at).toBe(0);
    // Many daily steps on a narrow slider: labels thin out and never overlap.
    const days = Array.from({ length: 16 }, (_, d) => new Date(Date.UTC(2026, 11, 8 + d)).toISOString());
    const thin = fitTicks(timeTicks(days, { now }), days.length, 280);
    const px = thin.map((t) => (t.at / 100) * 280);
    for (let i = 1; i < px.length; i++) expect(px[i]! - px[i - 1]!).toBeGreaterThanOrEqual(thin[i - 1]!.label.length * 6.5 + 12);
    expect(thin.length).toBeGreaterThan(2);
  });

  it("thins day labels to an even rhythm on a phone, leaving a partial last day unlabelled", () => {
    // A week of hours from 7 PM on the 8th to 6 AM on the 15th, as the weather forecast publishes.
    const hours = Array.from({ length: 156 }, (_, h) => new Date(Date.UTC(2026, 11, 8, 19 + h)).toISOString());
    const ticks = timeTicks(hours, { now, timeZone: "UTC" });
    expect(ticks[ticks.length - 1]!.label).toBe("Tue 15");
    const phone = fitTicks(ticks, hours.length, 290).map((t) => t.label);
    // Every other whole day, never "Thu 10" then a jump to "Tue 15"; the 6-hour Tue 15 would break the rhythm.
    expect(phone).toEqual(["Wed 9", "Fri 11", "Sun 13"]);
    const desktop = fitTicks(ticks, hours.length, 800).map((t) => t.label);
    expect(desktop).toEqual(["Tue 8", "Wed 9", "Thu 10", "Fri 11", "Sat 12", "Sun 13", "Mon 14", "Tue 15"]);
  });

  it("reads any common spelling of a time as one canonical instant", () => {
    const want = "2026-12-08T19:00:00.000Z";
    for (const v of [
      "2026-12-08T19:00:00Z",
      "2026-12-08T19:00:00.000Z",
      "2026-12-08T19:00Z",
      "2026-12-08T19",
      "2026-12-08 19:00:00",
      "2026-12-08T19:00:00+00:00",
      "2026-12-08T14:00:00-05:00",
      "2026-12-08T14:00:00-0500",
      "20261208T19",
      "20261208T190000Z",
      Date.UTC(2026, 11, 8, 19),
      Date.UTC(2026, 11, 8, 19) / 1000,
      BigInt(Date.UTC(2026, 11, 8, 19)) * 1_000_000n,
      new Date(want),
    ])
      expect(toInstant(v)).toBe(want);
    expect(toInstant("2026-12-08")).toBe("2026-12-08T00:00:00.000Z");
    expect(toInstant("not a date")).toBeNull();
    expect(canonicalTimes(["2026-12-08T19:00:00Z", "2026-12-08T19:00:00.000Z", "x"])).toEqual([want]);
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

describe("peekThumbnail", () => {
  it("is undefined before a render and holds the result after", async () => {
    const { autoThumbnail, peekThumbnail } = await import("./thumbnails");
    const c = { id: "nothing", url: "https://x/nothing/collection.json", title: "n", assets: [], styles: [], links: [] } as unknown as Parameters<
      typeof autoThumbnail
    >[0];
    expect(peekThumbnail(c)).toBeUndefined();
    const url = await autoThumbnail(c);
    expect(peekThumbnail(c)).toBe(url);
  });
});

describe("daily data beside hourly steps", () => {
  it("leaves dates out of an hourly slider and keeps them alone", async () => {
    const { mergeTimeLists } = await import("./time");
    const hours = ["2026-12-08T19:00:00Z", "2026-12-08T20:00:00Z", "2026-12-09T01:00:00Z"];
    const days = ["2026-12-08", "2026-12-09"];
    expect(mergeTimeLists([hours, days])).toEqual(hours.map((h) => new Date(h).toISOString()));
    expect(mergeTimeLists([days, ["2026-12-10"]])).toEqual(["2026-12-08T00:00:00.000Z", "2026-12-09T00:00:00.000Z"]);
  });

  it("shows the viewer's calendar day for daily data", async () => {
    const { stepIndexAt } = await import("./time");
    const days = ["2026-12-08", "2026-12-09"];
    // 1 AM UTC on the 9th is 7 PM on the 8th in Texas.
    expect(stepIndexAt(days, "2026-12-09T01:00:00Z", "America/Chicago")).toBe(0);
    expect(stepIndexAt(days, "2026-12-09T01:00:00Z", "UTC")).toBe(1);
  });
});

describe("AnimatedRasterGL memory", () => {
  it("keeps at most maxFrames decoded frames", async () => {
    const { AnimatedRasterGL } = await import("../components/animatedRaster");
    const gl = new AnimatedRasterGL("x", new Uint8Array(1024));
    gl.maxFrames = 3;
    const frame = { width: 1, height: 1, data: new Uint8Array(2), bounds: [0, 0, 1, 1] as [number, number, number, number] };
    for (const k of ["a", "b", "c", "d", "e"]) gl.addFrame(k, frame);
    expect(["a", "b", "c", "d", "e"].filter((k) => gl.hasFrame(k))).toEqual(["c", "d", "e"]);
  });

  it("keeps fewer large frames: a pixel budget, not a count, bounds the memory", async () => {
    const { AnimatedRasterGL, MIN_FRAMES } = await import("../components/animatedRaster");
    const gl = new AnimatedRasterGL("x", new Uint8Array(1024));
    gl.maxFrames = 40;
    gl.pixelBudget = 40 * 960 * 540;
    const frame = (width: number, height: number) => ({ width, height, data: new Uint8Array(2), bounds: [0, 0, 1, 1] as [number, number, number, number] });
    // NOAA's national grid: the full 40.
    gl.addFrame("noaa", frame(960, 540));
    expect(gl.capacity()).toBe(40);
    // A 2400 x 1335 grid (2 km) holds six times the pixels: six frames' worth of memory each.
    const big = new AnimatedRasterGL("y", new Uint8Array(1024));
    big.maxFrames = 40;
    big.pixelBudget = 40 * 960 * 540;
    const keys = Array.from({ length: 12 }, (_, i) => `t${i}`);
    for (const k of keys) big.addFrame(k, frame(2400, 1335));
    expect(big.capacity()).toBe(6);
    expect(keys.filter((k) => big.hasFrame(k))).toHaveLength(6);
    // A huge grid still keeps the minimum.
    const huge = new AnimatedRasterGL("z", new Uint8Array(1024));
    huge.pixelBudget = 1;
    huge.addFrame("a", frame(9000, 9000));
    expect(huge.capacity()).toBe(MIN_FRAMES);
  });
});

describe("time-proportional ticks", () => {
  it("gives each day the same width when later days have fewer steps", async () => {
    const { timePositions } = await import("./time");
    // Hourly for two days, then 6-hourly for five more, as NOAA's blend publishes.
    const t0 = Date.UTC(2026, 11, 9);
    const hours = [
      ...Array.from({ length: 48 }, (_, h) => t0 + h * 3_600_000),
      ...Array.from({ length: 21 }, (_, k) => t0 + 48 * 3_600_000 + k * 6 * 3_600_000),
    ].map((ms) => new Date(ms).toISOString());
    const ticks = timeTicks(hours, { now, timeZone: "UTC" });
    const byTime = fitTicks(ticks, timePositions(hours), 300).map((t) => t.label);
    expect(byTime).toEqual(["Wed 9", "Fri 11", "Sun 13", "Tue 15"]);
  });
});

describe("tick rhythm", () => {
  it("never adds a partial first day or an edge-pushed label to a thinned rhythm", async () => {
    const { timePositions } = await import("./time");
    // 7 PM on the 8th to 6 AM on the 15th: desktop once read "Tue 8 · Wed 9 · Fri 11 · Sun 13 · Tue 15".
    const hours = Array.from({ length: 156 }, (_, h) => new Date(Date.UTC(2026, 11, 8, 19 + h)).toISOString());
    const ticks = timeTicks(hours, { now, timeZone: "UTC" });
    for (const width of [200, 240, 300, 420]) {
      const shown = fitTicks(ticks, timePositions(hours), width);
      const centres = shown.map((t) => t.at);
      const gaps = centres.slice(1).map((c, i) => c - centres[i]!);
      for (const g of gaps) expect(Math.abs(g - gaps[0]!)).toBeLessThan(gaps[0]! / 3);
    }
  });
});

describe("narrow sliders", () => {
  it("keeps labelling whole days when a day is narrower than its label", () => {
    const hours = Array.from({ length: 168 }, (_, h) => new Date(Date.UTC(2026, 11, 8, h)).toISOString());
    const labels = fitTicks(timeTicks(hours, { now, timeZone: "UTC" }), hours.length, 240).map((t) => t.label);
    expect(labels).toEqual(["Tue 8", "Thu 10", "Sat 12", "Mon 14"]);
  });
});
