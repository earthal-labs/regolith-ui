// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { flattenCollections, loadCatalog, loadItems } from "./load";
import { downloadableAssets, renderPath } from "./render";
import { itemTimes } from "./time";

describe("loadCatalog on the Portolan reference catalog", () => {
  it("walks nested catalogs and finds every collection, skipping translations", async () => {
    const catalog = await loadCatalog(`${BASE}catalog.json`, { fetch: fixtureFetch });
    expect(catalog.title).toBe("Portolan Reference Catalog");
    expect(catalog.catalogs.map((c) => c.title)).toEqual([
      "Reference Basemaps",
      "Administrative Boundaries",
      "Mirrored Collections",
      "Raster Data",
      "Tabular Data",
    ]);
    const ids = flattenCollections(catalog).map((c) => c.id);
    expect(ids).toContain("boundaries/us-counties");
    expect(ids).toContain("raster/sample-scenes");
    expect(ids.some((id) => id.startsWith("ar/"))).toBe(false);
  });

  it("resolves asset hrefs, reads styles default-first, and keeps column descriptions", async () => {
    const catalog = await loadCatalog(`${BASE}catalog.json`, { fetch: fixtureFetch });
    const counties = flattenCollections(catalog).find((c) => c.id === "boundaries/us-counties")!;
    expect(counties.path).toEqual(["Administrative Boundaries"]);
    expect(counties.thumbnail).toBe(`${BASE}boundaries/us-counties/thumbnail.png`);
    expect(counties.styles[0]).toMatchObject({ key: "style-states", isDefault: true });
    expect(counties.styles).toHaveLength(5);
    expect(counties.bbox?.[0]).toBeCloseTo(-179.146711);
    expect(counties.columns.find((c) => c.name === "GEOID")?.description).toMatch(/join key/);
    expect(renderPath(counties)).toMatchObject({ kind: "pmtiles", asset: { href: `${BASE}boundaries/us-counties/us-counties.pmtiles` } });
    expect(downloadableAssets(counties).map((a) => a.key)).toEqual(["data", "source", "visual"]);
  });

  it("chooses a render path by inspection, and explains when it can't draw", async () => {
    const all = flattenCollections(await loadCatalog(`${BASE}catalog.json`, { fetch: fixtureFetch }));
    const byId = Object.fromEntries(all.map((c) => [c.id, renderPath(c)]));
    // A multi-scene collection draws its Web Mercator overview.
    expect(byId["raster/sample-scenes"]).toMatchObject({ kind: "cog", asset: { key: "overview" } });
    // A single UTM COG can't be drawn by the browser COG protocol.
    expect(byId["raster/sample-cog"]).toMatchObject({ kind: "none" });
    expect((byId["raster/sample-cog"] as { reason: string }).reason).toMatch(/EPSG:32618/);
    // Small points with no PMTiles render from the GeoParquet source.
    expect(byId["reference/natural-earth-populated-places"]).toMatchObject({ kind: "geoparquet" });
    // A table without geometry isn't drawable.
    expect(byId["tabular/eurostat-electricity-prices"]).toMatchObject({ kind: "none" });
  });

  it("loads items and their times", async () => {
    const all = flattenCollections(await loadCatalog(`${BASE}catalog.json`, { fetch: fixtureFetch }));
    const scenes = all.find((c) => c.id === "raster/sample-scenes")!;
    const items = await loadItems(scenes, { fetch: fixtureFetch });
    expect(items).toHaveLength(16);
    expect(items[0]!.assets[0]!.href).toMatch(/sample-scenes-r1c1\/sample-scenes-r1c1\.tif$/);
    expect(itemTimes(items)).toEqual(["1999-04-15T00:00:00.000Z"]);
  });

  it("accepts a single collection URL", async () => {
    const catalog = await loadCatalog(`${BASE}boundaries/us-counties/collection.json`, { fetch: fixtureFetch });
    expect(catalog.collections.map((c) => c.id)).toEqual(["boundaries/us-counties"]);
  });

  it("reports a missing catalog", async () => {
    await expect(loadCatalog(`${BASE}nope.json`, { fetch: fixtureFetch })).rejects.toThrow(/HTTP 404/);
  });
});
