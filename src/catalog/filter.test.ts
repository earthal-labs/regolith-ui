// @vitest-environment node
import { describe, expect, it } from "vitest";
import { conditionsToFilter, evaluateFilter, filterableColumns, isNumericColumn } from "./filter";
import { formatArea, formatDistance, geometryBBox, pathLength, ringArea, unionBBox } from "./geo";
import { formatHash, parseHash } from "../tools/ShareLink";

describe("filters", () => {
  const row = { NAME: "Thurston", STATE_NAME: "Washington", ALAND: 1_870_000_000 };
  it("builds MapLibre expressions and evaluates them the same way", () => {
    const f = conditionsToFilter([
      { column: "STATE_NAME", op: "==", value: "Washington" },
      { column: "ALAND", op: ">", value: 1e9 },
    ]);
    expect(f).toEqual(["all", ["==", ["to-string", ["get", "STATE_NAME"]], "Washington"], [">", ["to-number", ["get", "ALAND"]], 1e9]]);
    expect(evaluateFilter(f, row)).toBe(true);
    expect(evaluateFilter(f, { ...row, ALAND: 5 })).toBe(false);
  });
  it("does case-insensitive contains and any-matching", () => {
    const f = conditionsToFilter(
      [
        { column: "NAME", op: "contains", value: "THURS" },
        { column: "NAME", op: "==", value: "x" },
      ],
      "any",
    );
    expect(evaluateFilter(f, row)).toBe(true);
    expect(evaluateFilter(f, { NAME: "King" })).toBe(false);
  });
  it("returns no filter for no conditions", () => {
    expect(conditionsToFilter([])).toBeUndefined();
  });
  it("knows numeric and filterable columns", () => {
    expect(isNumericColumn({ type: "bigint" })).toBe(true);
    expect(isNumericColumn({ type: "varchar" })).toBe(false);
    expect(
      filterableColumns([
        { name: "geom", type: "geometry('epsg:4269')" },
        { name: "bbox", type: "struct(xmin double)" },
        { name: "NAME", type: "varchar" },
      ]).map((c) => c.name),
    ).toEqual(["NAME"]);
  });
});

describe("geodesy", () => {
  it("measures distances and areas on the sphere", () => {
    // Olympia to downtown Seattle is about 77 km in a straight line.
    expect(
      pathLength([
        [-122.9007, 47.0379],
        [-122.3321, 47.6062],
      ]) / 1000,
    ).toBeCloseTo(77, -1);
    // A 1 x 1 degree cell at the equator is about 12,364 km².
    expect(
      ringArea([
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) / 1e6,
    ).toBeCloseTo(12364, -2);
    expect(formatDistance(1500)).toBe("1.5 km");
    expect(formatDistance(1609.344, "imperial")).toBe("1 mi");
    expect(formatArea(20_000)).toBe("2 ha");
  });
  it("finds geometry bounding boxes", () => {
    expect(
      geometryBBox({
        type: "LineString",
        coordinates: [
          [1, 2],
          [3, -4],
        ],
      }),
    ).toEqual([1, -4, 3, 2]);
  });
  it("puts one box around several", () => {
    expect(
      unionBBox([
        [3.3, 50.7, 7.2, 53.6],
        [-71.2, 42.2, -70.9, 42.4],
      ]),
    ).toEqual([-71.2, 42.2, 7.2, 53.6]);
    expect(unionBBox([[4, 51, 5, 52]])).toEqual([4, 51, 5, 52]);
    expect(unionBBox([])).toBeUndefined();
  });
  it("counts a box written across the antimeridian as the whole way round", () => {
    expect(
      unionBBox([
        [172, -48, -176, -34],
        [10, 0, 20, 5],
      ]),
    ).toEqual([-180, -48, 180, 5]);
  });
  it("leaves out boxes that say nothing usable", () => {
    const broken = [undefined, [Number.NaN, 0, 1, 1], [0, 10, 1, 5], [0, 0, 1] as unknown, [0, 0, Infinity, 1]] as Parameters<typeof unionBBox>[0];
    expect(unionBBox(broken)).toBeUndefined();
    expect(unionBBox([...broken, [1, 2, 3, 4]])).toEqual([1, 2, 3, 4]);
  });
});

describe("URL state", () => {
  it("round-trips view, layers and time", () => {
    const hash = formatHash({ zoom: 5, lat: 47.03788, lng: -122.9007, layers: ["boundaries/us-counties", "raster/x"], time: "2026-07-01T06:00:00Z" });
    expect(hash).toBe("#map=5.00/47.03788/-122.90070&layers=boundaries/us-counties,raster/x&time=2026-07-01T06:00:00Z");
    expect(parseHash(hash)).toEqual({ zoom: 5, lat: 47.03788, lng: -122.9007, layers: ["boundaries/us-counties", "raster/x"], time: "2026-07-01T06:00:00Z" });
  });
});
