// @vitest-environment node
import type { ExpressionSpecification, LayerSpecification } from "maplibre-gl";
import { describe, expect, it } from "vitest";
import { rampColorFunction, type RasterRamp } from "./colormap";
import { legendFromLayers } from "./legend";
import {
  classBreaks,
  cleanSymbology,
  displayLUT,
  jenksBreaks,
  levelValues,
  parseSymbology,
  quantile,
  rampColors,
  rasterSymbologyRamp,
  stretchRange,
  symbolizeLayers,
  symbologyPaint,
  uniqueCategories,
  valueStats,
  vectorColor,
  type Symbology,
} from "./symbology";

const get = (f: string) => ["get", f] as ExpressionSpecification;

describe("valueStats", () => {
  it("ignores nulls, empties, NaN and text, but reads numeric strings", () => {
    const s = valueStats([3, null, undefined, "", "abc", NaN, Infinity, "7", 5, 1n])!;
    expect(s.count).toBe(4);
    expect(s.min).toBe(1);
    expect(s.max).toBe(7);
    expect(s.mean).toBe(4);
  });

  it("is undefined when nothing is a number", () => {
    expect(valueStats([null, "a", undefined])).toBeUndefined();
    expect(valueStats([])).toBeUndefined();
  });

  it("samples big inputs but keeps the true ends", () => {
    const values = Array.from({ length: 100_000 }, (_, i) => i);
    const s = valueStats(values)!;
    expect(s.count).toBe(100_000);
    expect(s.sorted.length).toBeLessThanOrEqual(4000);
    expect(s.sorted[0]).toBe(0);
    expect(s.sorted.at(-1)).toBe(99_999);
  });
});

describe("class breaks", () => {
  const stats = valueStats(Array.from({ length: 101 }, (_, i) => i))!;

  it("equal interval splits the range evenly", () => {
    expect(classBreaks(stats, "equal", 4)).toEqual([25, 50, 75]);
  });

  it("quantile puts the same count in each class", () => {
    expect(classBreaks(stats, "quantile", 4)).toEqual([25, 50, 75]);
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
  });

  it("natural breaks find obvious clusters", () => {
    const clustered = [1, 2, 3, 2, 1, 50, 51, 52, 50, 100, 101, 99, 100];
    expect(
      jenksBreaks(
        [...clustered].sort((a, b) => a - b),
        3,
      ),
    ).toEqual([50, 99]);
    expect(classBreaks(valueStats(clustered)!, "jenks", 3)).toEqual([50, 99]);
  });

  it("standard deviation classes centre on the mean", () => {
    const b = classBreaks(stats, "stddev", 4);
    expect(b).toHaveLength(3);
    expect(b[1]).toBeCloseTo(50, 5);
  });

  it("never repeats a break, so a field with one or two values still draws", () => {
    expect(classBreaks(valueStats([5, 5, 5])!, "quantile", 5)).toEqual([5]);
    expect(classBreaks(valueStats([5, 5, 5])!, "equal", 5)).toEqual([5]);
    const two = classBreaks(valueStats([0, 0, 0, 10, 10, 10])!, "jenks", 5);
    expect(two.every((b, i) => i === 0 || b > two[i - 1]!)).toBe(true);
  });

  it("clamps the class count and keeps manual breaks", () => {
    expect(classBreaks(stats, "equal", 50)).toHaveLength(9);
    expect(classBreaks(stats, "equal", 0)).toHaveLength(1);
    expect(classBreaks(stats, "manual", 3, [10, 90])).toEqual([10, 90]);
  });

  it("rounds breaks so they read cleanly", () => {
    const s = valueStats([0, 1 / 3, 2 / 3, 1])!;
    expect(classBreaks(s, "equal", 3)).toEqual([0.3333, 0.6667]);
  });
});

describe("stretches", () => {
  const stats = valueStats([...Array.from({ length: 98 }, (_, i) => i + 1), -1000, 1000])!;
  it("min-max uses the extremes, percent clip drops outliers", () => {
    expect(stretchRange(stats, "minmax")).toEqual([-1000, 1000]);
    const [lo, hi] = stretchRange(stats, "percent", { percent: 2 });
    expect(lo).toBeGreaterThan(0);
    expect(hi).toBeLessThan(100);
  });
  it("standard deviation stays inside the data; custom keeps what was typed", () => {
    const [lo, hi] = stretchRange(stats, "stddev", { stddevs: 1 });
    expect(lo).toBeGreaterThanOrEqual(-1000);
    expect(hi).toBeLessThanOrEqual(1000);
    expect(stretchRange(stats, "custom", { current: [10, 20] })).toEqual([10, 20]);
  });
  it("never gives an empty range", () => {
    expect(stretchRange(valueStats([4, 4])!, "minmax")).toEqual([4, 5]);
  });
});

describe("vector colours", () => {
  it("classified draws steps the legend can read, with a no-data colour", () => {
    const sym: Symbology = { type: "classified", field: "pop", colormap: "blues", breaks: [10, 20] };
    const layers = symbolizeLayers([{ id: "a", type: "fill", source: "s", paint: { "fill-color": "#000" } } as LayerSpecification], sym, get);
    const [section] = legendFromLayers(layers);
    expect(section).toMatchObject({ kind: "classes", property: "pop" });
    expect(section!.entries.map((e) => e.label)).toEqual(["Under 10", "10 to 20", "20 and over", "No data"]);
  });

  it("continuous draws a ramp from min to max", () => {
    const color = vectorColor({ type: "continuous", field: "t", min: 0, max: 100 }, get("t")) as unknown[];
    expect(color[0]).toBe("case");
    const [section] = legendFromLayers(
      symbolizeLayers([{ id: "c", type: "circle", source: "s" } as LayerSpecification], { type: "continuous", field: "t", min: 0, max: 100 }, get),
    );
    expect(section!.kind).toBe("ramp");
    expect(section!.entries[0]!.label).toBe("0");
    expect(section!.entries.at(-2)!.label).toBe("100");
  });

  it("unique values match as text, so 1 and '1' are the same category", () => {
    const sym: Symbology = { type: "unique", field: "kind", categories: [{ value: "1", color: "#ff0000" }], other: "#cccccc" };
    expect(vectorColor(sym, get("kind"))).toEqual(["match", ["to-string", ["get", "kind"]], "1", "#ff0000", "#cccccc"]);
    const [section] = legendFromLayers(symbolizeLayers([{ id: "a", type: "fill", source: "s" } as LayerSpecification], sym, get));
    expect(section).toMatchObject({ kind: "categories", property: "kind" });
  });

  it("is undefined until it has what it needs", () => {
    expect(vectorColor({ type: "classified", field: "x" }, get("x"))).toBeUndefined();
    expect(vectorColor({ type: "continuous", field: "x" }, get("x"))).toBeUndefined();
  });

  it("leaves polygon outlines alone and sizes points and lone lines", () => {
    const layers = [
      { id: "fill", type: "fill", source: "s", "source-layer": "a" },
      { id: "outline", type: "line", source: "s", "source-layer": "a" },
      { id: "roads", type: "line", source: "s", "source-layer": "b" },
      { id: "pts", type: "circle", source: "s", "source-layer": "c" },
      { id: "labels", type: "symbol", source: "s", "source-layer": "a" },
    ] as LayerSpecification[];
    const paint = symbologyPaint(layers, { type: "single", color: "#123456", size: 3 }, get);
    expect(paint.get("fill")).toEqual({ "fill-color": "#123456" });
    expect(paint.has("outline")).toBe(false);
    expect(paint.get("roads")).toEqual({ "line-color": "#123456", "line-width": 3 });
    expect(paint.get("pts")).toEqual({ "circle-color": "#123456", "circle-radius": 3 });
    expect(paint.has("labels")).toBe(false);
  });

  it("reads joined columns from feature state", () => {
    const fromState = (f: string) => ["feature-state", f] as ExpressionSpecification;
    const [section] = legendFromLayers(
      symbolizeLayers([{ id: "a", type: "fill", source: "s" } as LayerSpecification], { type: "classified", field: "tmax", breaks: [50] }, fromState),
    );
    expect(section!.property).toBe("tmax");
  });

  it("puts the most common categories first", () => {
    const cats = uniqueCategories(["b", "a", "b", null, "", "c", "b", "a"]);
    expect(cats.map((c) => c.value)).toEqual(["b", "a", "c"]);
    expect(
      uniqueCategories(
        Array.from({ length: 100 }, (_, i) => i),
        24,
      ),
    ).toHaveLength(24);
  });
});

describe("raster symbology", () => {
  const base: RasterRamp = { colormap: "viridis", min: 0, max: 100, nodata: 255, unit: "°F" };

  it("keeps nodata, scale and unit from the catalog and takes the symbology's range and colours", () => {
    const r = rasterSymbologyRamp(base, { type: "stretch", min: 20, max: 80, colormap: "reds", reverse: true });
    expect(r).toMatchObject({ min: 20, max: 80, colormap: "reds_r", nodata: 255, unit: "°F" });
    expect(rasterSymbologyRamp(base, undefined)).toBe(base);
    expect(rasterSymbologyRamp(base, { type: "single", color: "#fff" })).toBe(base);
  });

  it("classified rasters colour by class, in the lookup table and per pixel", () => {
    const r = rasterSymbologyRamp(base, { type: "classified", breaks: [50], colors: ["#0000ff", "#ff0000"] });
    const lut = displayLUT(r, base);
    expect([...lut.subarray(0, 3)]).toEqual([0, 0, 255]);
    expect([...lut.subarray(255 * 4, 255 * 4 + 3)]).toEqual([255, 0, 0]);
    const color = new Uint8ClampedArray(4);
    rampColorFunction(r)([75], color);
    expect([...color]).toEqual([255, 0, 0, 255]);
    rampColorFunction(r)([255], color);
    expect(color[3]).toBe(0);
  });

  it("a narrower stretch saturates the ends of the lookup table", () => {
    const lut = displayLUT(rasterSymbologyRamp(base, { type: "stretch", min: 40, max: 60, colormap: "greys" }), base);
    expect([...lut.subarray(0, 3)]).toEqual([...lut.subarray(100 * 4, 100 * 4 + 3)]);
    expect([...lut.subarray(255 * 4, 255 * 4 + 3)]).toEqual([0, 0, 0]);
  });

  it("reads values back from decoded levels, skipping nodata", () => {
    const data = new Uint8Array([0, 255, 255, 255, 128, 0]);
    expect(levelValues(data, base)).toEqual([0, 100]);
  });

  it("samples ramps end to end", () => {
    expect(rampColors("greys", 2)).toEqual(["#ffffff", "#000000"]);
    expect(rampColors("greys", 2, true)).toEqual(["#000000", "#ffffff"]);
  });
});

describe("parseSymbology", () => {
  it("keeps a well-formed style", () => {
    const sym = { type: "classified", field: "pop", colormap: "Blues", method: "jenks", breaks: [1, 2], colors: ["#000000", "#111111", "#222222"], size: 3 };
    expect(parseSymbology(sym)).toEqual({ ...sym, colormap: "blues" });
  });

  it("drops what doesn't fit instead of drawing it wrong", () => {
    expect(parseSymbology({ type: "nope" })).toBeUndefined();
    expect(parseSymbology(null)).toBeUndefined();
    expect(parseSymbology("classified")).toBeUndefined();
    const s = parseSymbology({
      type: "classified",
      breaks: [3, 2],
      colormap: "not-a-ramp",
      color: "red",
      size: 400,
      min: 5,
      max: 1,
      categories: [
        { value: "a", color: "#zzzzzz" },
        { value: {}, color: "#ffffff" },
        { value: 2, color: "#ffffff", label: "Two" },
      ],
      wind: { streaks: "rainbow" },
    })!;
    expect(s).toEqual({ type: "classified", categories: [{ value: "2", color: "#ffffff", label: "Two" }] });
  });

  it("reads wind options", () => {
    expect(parseSymbology({ type: "stretch", wind: { streaks: "layer", layer: "grid/temp", field: false } })!.wind).toEqual({
      streaks: "layer",
      layer: "grid/temp",
      field: false,
    });
  });

  it("round-trips through cleanSymbology, dropping fields the type doesn't use", () => {
    const sym: Symbology = { type: "stretch", stretch: "minmax", percent: 2, min: 0, max: 1, colormap: "viridis", field: "x", breaks: [1] };
    const clean = cleanSymbology(sym);
    expect(clean).toEqual({ type: "stretch", stretch: "minmax", min: 0, max: 1, colormap: "viridis" });
    expect(parseSymbology(JSON.parse(JSON.stringify(clean)))).toEqual(clean);
  });
});
