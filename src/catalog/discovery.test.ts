import { describe, expect, it } from "vitest";
import { parseCollection } from "./load";
import { agoLabel, datasetFacts, discover, facetOptions, freshnessLabel, searchScore, spanLabel, toggleFacet } from "./discovery";
import type { PortolanCollection } from "./types";

function col(id: string, extra: Record<string, unknown>, assets: Record<string, unknown> = {}, path: string[] = []): PortolanCollection {
  const c = parseCollection(
    {
      type: "Collection",
      id,
      title: extra.title ?? id,
      description: extra.description ?? "",
      license: extra.license ?? "CC-BY-4.0",
      extent: { spatial: { bbox: [[-1, -1, 1, 1]] }, temporal: { interval: [extra.interval ?? [null, null]] } },
      links: [],
      assets,
      ...extra,
    },
    `https://x.test/${id}/collection.json`,
  );
  return { ...c, path };
}

const tif = { data: { href: "a.tif", type: "image/tiff; application=geotiff", roles: ["data"], "file:size": 1000 } };
const pm = { data: { href: "a.pmtiles", type: "application/vnd.pmtiles", roles: ["data"], "file:size": 500 }, extra: { href: "b.csv", "file:size": 25 } };

const temp = col(
  "temp",
  {
    title: "Air temperature",
    keywords: ["temperature", "forecast"],
    providers: [
      { name: "Host", roles: ["host"] },
      { name: "NOAA", roles: ["producer"] },
    ],
    updated: "2026-12-08T00:00:00Z",
  },
  tif,
  ["Weather"],
);
const wind = col(
  "wind",
  {
    title: "Wind",
    description: "Gusts and temperature advection.",
    keywords: ["wind", "forecast"],
    providers: [{ name: "NOAA" }],
    updated: "2026-12-01T00:00:00Z",
  },
  tif,
  ["Weather"],
);
const counties = col(
  "counties",
  {
    title: "US counties",
    keywords: ["boundaries"],
    providers: [{ name: "Census" }],
    license: "Public domain",
    interval: ["2024-01-01T00:00:00Z", "2024-12-31T00:00:00Z"],
  },
  pm,
  ["Boundaries"],
);
const all = [temp, wind, counties];

describe("datasetFacts", () => {
  it("reads kind, producers first, group, update time, span and total size from plain STAC", () => {
    const f = datasetFacts(temp);
    expect(f.kind).toBe("Raster");
    expect(f.providers).toEqual(["NOAA", "Host"]);
    expect(f.group).toBe("Weather");
    expect(f.updated).toBe("2026-12-08T00:00:00Z");
    expect(f.bytes).toBe(1000);
    const c = datasetFacts(counties);
    expect(c.kind).toBe("Vector");
    expect(c.bytes).toBe(525);
    expect(c.span).toBe("2024");
    expect(c.updated).toBeUndefined();
  });

  it("takes the publisher from STAC contacts, never from providers", () => {
    const withContact = col("c1", {
      contacts: [
        { name: "Data desk", roles: ["pointOfContact"] },
        { name: "Ana Ruiz", roles: ["publisher"], logo: { href: "ana.png", rel: "icon" } },
      ],
    });
    expect(datasetFacts(withContact).publisher).toEqual({ name: "Ana Ruiz", image: "https://x.test/c1/ana.png" });
    expect(datasetFacts(temp).publisher).toBeUndefined();
    const unsafe = col("c2", { contacts: [{ organization: "GIS team", roles: ["publisher"], logo: { href: "javascript:alert(1)" } }] });
    expect(datasetFacts(unsafe).publisher).toEqual({ name: "GIS team", image: undefined });
  });

  it("words time spans", () => {
    expect(spanLabel(["2019-05-01T00:00:00Z", null])).toBe("Since 2019");
    expect(spanLabel(["2019-05-01T00:00:00Z", "2025-01-01T00:00:00Z"])).toBe("2019 to 2025");
    expect(spanLabel([null, null])).toBeUndefined();
    expect(spanLabel(undefined)).toBeUndefined();
  });
});

describe("facets", () => {
  it("counts each option against the other facets' choices, not its own", () => {
    const sel = { provider: ["NOAA"] };
    expect(facetOptions(all, "provider", sel)).toEqual([
      { value: "NOAA", count: 2 },
      { value: "Census", count: 1 },
      { value: "Host", count: 1 },
    ]);
    expect(facetOptions(all, "keyword", sel)).toEqual([
      { value: "forecast", count: 2 },
      { value: "temperature", count: 1 },
      { value: "wind", count: 1 },
    ]);
    expect(facetOptions(all, "group")).toEqual([
      { value: "Weather", count: 2 },
      { value: "Boundaries", count: 1 },
    ]);
  });

  it("keeps a chosen option listed when other choices leave it at zero", () => {
    const opts = facetOptions(all, "keyword", { keyword: ["boundaries"], provider: ["NOAA"] });
    expect(opts.find((o) => o.value === "boundaries")).toEqual({ value: "boundaries", count: 0 });
  });

  it("ORs within a facet and ANDs across facets", () => {
    expect(discover(all, { selection: { keyword: ["wind", "boundaries"] } }).map((c) => c.id)).toEqual(["wind", "counties"]);
    expect(discover(all, { selection: { keyword: ["wind", "boundaries"], group: ["Weather"] } }).map((c) => c.id)).toEqual(["wind"]);
  });

  it("toggles values and drops an emptied facet", () => {
    const a = toggleFacet({}, "kind", "Raster");
    expect(a).toEqual({ kind: ["Raster"] });
    expect(toggleFacet(a, "kind", "Raster")).toEqual({});
  });
});

describe("search and sort", () => {
  it("needs every word to match and ranks title matches above description matches", () => {
    expect(searchScore(counties, "temperature")).toBe(0);
    expect(discover(all, { query: "temperature" }).map((c) => c.id)).toEqual(["temp", "wind"]);
    expect(discover(all, { query: "noaa forecast" }).map((c) => c.id)).toEqual(["temp", "wind"]);
    expect(discover(all, { query: "noaa boundaries" })).toEqual([]);
  });

  it("sorts by name, by most recently updated, or keeps catalog order", () => {
    expect(discover(all).map((c) => c.id)).toEqual(["temp", "wind", "counties"]);
    expect(discover(all, { sort: "title" }).map((c) => c.id)).toEqual(["temp", "counties", "wind"]);
    expect(discover(all, { sort: "updated" }).map((c) => c.id)).toEqual(["temp", "wind", "counties"]);
  });

  it("says Published until the dataset is updated, then Updated, in few words", () => {
    const now = new Date(2026, 11, 9, 15, 0);
    const at = (d: number, h = 9) => new Date(2026, 11, d, h).toISOString();
    expect(agoLabel(at(9), now)).toBe("today");
    expect(agoLabel(at(8, 23), now)).toBe("yesterday");
    expect(agoLabel(at(4), now)).toBe("this week");
    expect(agoLabel(at(3), now)).toBe("this week");
    expect(agoLabel(at(2), now)).toBe("this month");
    expect(agoLabel(new Date(2026, 10, 20).toISOString(), now)).toBe("this month");
    expect(agoLabel(new Date(2025, 2, 4).toISOString(), now)).toBe("in 2025");
    expect(freshnessLabel({ created: at(4) }, now)).toBe("Published this week");
    // Touched within an hour of publishing: still just published.
    expect(freshnessLabel({ created: at(4, 9), updated: at(4, 9) }, now)).toBe("Published this week");
    expect(freshnessLabel({ created: new Date(2024, 1, 1).toISOString(), updated: at(8) }, now)).toBe("Updated yesterday");
    expect(freshnessLabel({ updated: at(9) }, now)).toBe("Updated today");
    expect(freshnessLabel({}, now)).toBeUndefined();
  });
});
