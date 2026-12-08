// @vitest-environment node
import type { StyleSpecification } from "maplibre-gl";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BASE } from "../../test/fixtureFetch";
import { LAYER_META_KEY, prepareStyle } from "./style";

const read = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../test/fixtures/portolan-reference/${path}`, import.meta.url), "utf8")) as StyleSpecification;

describe("prepareStyle", () => {
  it("resolves pmtiles:// URLs against the style file and namespaces ids", () => {
    const styleUrl = `${BASE}boundaries/us-counties/styles/land-area.json`;
    const prepared = prepareStyle(read("boundaries/us-counties/styles/land-area.json"), styleUrl, "boundaries/us-counties");
    expect(prepared.sources).toEqual({
      "regolith:boundaries/us-counties/data": { type: "vector", url: `pmtiles://${BASE}boundaries/us-counties/us-counties.pmtiles` },
    });
    expect(prepared.layers[0]).toMatchObject({
      id: "regolith:boundaries/us-counties/us-counties",
      source: "regolith:boundaries/us-counties/data",
      "source-layer": "us-counties",
      metadata: { [LAYER_META_KEY]: "boundaries/us-counties" },
    });
  });

  it("turns a .parquet source into an empty GeoJSON source to fill", () => {
    const styleUrl = `${BASE}reference/natural-earth-populated-places/styles/places.json`;
    const prepared = prepareStyle(read("reference/natural-earth-populated-places/styles/places.json"), styleUrl, "places");
    expect(prepared.parquetSources).toEqual([
      { id: "regolith:places/data", url: `${BASE}reference/natural-earth-populated-places/natural-earth-populated-places.parquet` },
    ]);
    expect(prepared.sources["regolith:places/data"]).toMatchObject({ type: "geojson" });
  });
});
