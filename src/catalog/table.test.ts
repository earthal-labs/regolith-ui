import { describe, expect, it, vi } from "vitest";
import { applyJoin, setJoinedState } from "../components/useTableJoin";
import { legendFromColor } from "./legend";
import { groupByTime, joinColorExpression, joinColumns, type TableJoin } from "./table";
import type { LayerSpecification, Map as MapLibreMap } from "maplibre-gl";

const join: TableJoin = {
  url: "https://x.test/run.parquet",
  key: "GEOID",
  sourceLayer: "counties",
  timeColumn: "time",
  color: {
    column: "temp",
    stops: [
      [0, "#0000ff"],
      [30, "#ff0000"],
    ],
  },
};

describe("table joins", () => {
  it("reads only the key, time and colour columns", () => {
    expect(joinColumns(join)).toEqual(["GEOID", "time", "temp"]);
  });

  it("groups rows by time", () => {
    const t = groupByTime(
      [
        { GEOID: "1", time: new Date("2026-12-08T01:00:00Z"), temp: 3 },
        { GEOID: "1", time: "2026-12-08T00:00:00Z", temp: 2 },
        { GEOID: "2", time: "2026-12-08T00:00:00Z", temp: 5 },
      ],
      "time",
    );
    expect(t.times).toEqual(["2026-12-08T00:00:00.000Z", "2026-12-08T01:00:00.000Z"]);
    expect(t.rows.get("2026-12-08T00:00:00.000Z")).toHaveLength(2);
  });

  it("promotes the key to feature ids and colours the joined layer, leaving polygon outlines alone", () => {
    const set = applyJoin(
      {
        sources: { s: { type: "vector", url: "pmtiles://x" } },
        layers: [
          { id: "f", type: "fill", source: "s", "source-layer": "counties", paint: { "fill-color": "#ccc" } },
          { id: "l", type: "line", source: "s", "source-layer": "counties", paint: { "line-color": "#333" } },
          { id: "o", type: "fill", source: "s", "source-layer": "states", paint: { "fill-color": "#ccc" } },
        ] as LayerSpecification[],
      },
      join,
    );
    expect(set.sources.s).toMatchObject({ promoteId: { counties: "GEOID" } });
    const paint = (id: string) => (set.layers.find((l) => l.id === id)!.paint as Record<string, unknown>)[id === "l" ? "line-color" : "fill-color"];
    expect(paint("f")).toEqual(joinColorExpression(join.color!));
    expect(paint("l")).toBe("#333");
    expect(paint("o")).toBe("#ccc");
  });

  it("explains the join colour in the legend, with a no-data entry", () => {
    const section = legendFromColor(joinColorExpression(join.color!), "fill", undefined)!;
    expect(section.kind).toBe("ramp");
    expect(section.property).toBe("temp");
    expect(section.entries.map((e) => e.label)).toEqual(["0", "30", "No data"]);
  });

  it("writes the values for the nearest time into feature state", () => {
    const calls: unknown[] = [];
    const map = {
      getSource: () => ({}),
      removeFeatureState: vi.fn(),
      setFeatureState: (f: unknown, s: unknown) => calls.push([f, s]),
    } as unknown as MapLibreMap;
    const table = groupByTime(
      [
        { GEOID: "1", time: "2026-12-08T00:00:00Z", temp: 2 },
        { GEOID: "1", time: "2026-12-08T01:00:00Z", temp: 3 },
      ],
      "time",
    );
    setJoinedState(map, { sources: { s: { type: "vector" } }, layers: [] }, join, table, "2026-12-08T00:50:00Z");
    expect(calls).toEqual([[{ source: "s", sourceLayer: "counties", id: "1" }, { temp: 3 }]]);
  });
});
