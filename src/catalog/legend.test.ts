// @vitest-environment node
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legendFromClasses, legendFromColor, legendFromLayers } from "./legend";

const read = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../test/fixtures/portolan-reference/${path}`, import.meta.url), "utf8")) as StyleSpecification;

describe("legend", () => {
  it("reads step expressions as class breaks", () => {
    const [section] = legendFromLayers(read("boundaries/us-counties/styles/land-area.json").layers as LayerSpecification[]);
    expect(section).toMatchObject({ kind: "classes", property: "ALAND", symbol: "fill" });
    expect(section!.entries.map((e) => e.label)).toEqual(["Under 1B", "1B to 2.5B", "2.5B to 10B", "10B and over"]);
  });

  it("reads match expressions as categories and caps long lists", () => {
    const [section] = legendFromLayers(read("boundaries/us-counties/styles/states.json").layers as LayerSpecification[], "Counties", 5);
    expect(section).toMatchObject({ kind: "categories", property: "STATE_NAME" });
    expect(section!.entries).toHaveLength(5);
    expect(section!.more).toBeGreaterThan(40);
  });

  it("reads interpolate as a ramp and constants as one swatch", () => {
    expect(legendFromColor(["interpolate", ["linear"], ["get", "pop"], 0, "#fff", 100, "#000"], "circle", undefined)).toMatchObject({
      kind: "ramp",
      property: "pop",
      entries: [
        { label: "0", color: "#fff" },
        { label: "100", color: "#000" },
      ],
    });
    expect(legendFromColor("#e15759", "circle", "Places")).toMatchObject({ kind: "single", entries: [{ label: "Places", color: "#e15759" }] });
  });

  it("declines expressions it can't explain", () => {
    expect(legendFromColor(["case", ["has", "x"], "#000", "#fff"], "fill", undefined)).toBeUndefined();
  });

  it("builds raster class legends from STAC classification", () => {
    expect(legendFromClasses([{ value: 1, name: "water", title: "Open water", color_hint: "4E79A7" }]).entries).toEqual([
      { label: "Open water", color: "#4E79A7" },
    ]);
  });
});
