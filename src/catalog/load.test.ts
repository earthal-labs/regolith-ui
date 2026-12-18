// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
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
    // A single UTM COG is warped to Web Mercator in the browser.
    expect(byId["raster/sample-cog"]).toMatchObject({ kind: "cog", crs: expect.stringContaining("+zone=18") as unknown });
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

describe("a relative catalog URL", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("resolves against the page, so child links resolve against the catalog", async () => {
    vi.stubGlobal("location", { href: "https://site.example/portal/index.html" });
    const docs: Record<string, unknown> = {
      "https://site.example/portal/catalog/catalog.json": { type: "Catalog", id: "root", links: [{ rel: "child", href: "./parks/collection.json" }] },
      "https://site.example/portal/catalog/parks/collection.json": { type: "Collection", id: "parks", title: "Parks", extent: {}, links: [] },
    };
    const fetch = async (input: RequestInfo | URL) => {
      const body = docs[String(input)];
      return body ? new Response(JSON.stringify(body)) : new Response("", { status: 404 });
    };
    const catalog = await loadCatalog("./catalog/catalog.json", { fetch });
    expect(catalog.url).toBe("https://site.example/portal/catalog/catalog.json");
    expect(flattenCollections(catalog).map((c) => c.id)).toEqual(["parks"]);
  });
});

describe("a collection that groups its items under subcatalogs", () => {
  const base = "https://cat.example/";
  const docs: Record<string, unknown> = {
    "catalog.json": { type: "Catalog", id: "root", links: [{ rel: "child", href: "./temp/collection.json" }] },
    "temp/collection.json": {
      type: "Collection",
      id: "temp",
      title: "Temperature",
      extent: {},
      links: [
        { rel: "item", href: "./h00/h00.json" },
        { rel: "child", href: "./2026-12-11/catalog.json" },
        { rel: "child", href: "./2026-12-12/catalog.json" },
      ],
    },
    "temp/2026-12-11/catalog.json": {
      type: "Catalog",
      id: "d1",
      links: [
        { rel: "item", href: "../h01/h01.json" },
        { rel: "item", href: "../h02/h02.json" },
      ],
    },
    "temp/2026-12-12/catalog.json": { type: "Catalog", id: "d2", links: [{ rel: "item", href: "../h03/h03.json" }] },
  };
  const fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    const id = /\/(h\d\d)\.json$/.exec(url)?.[1];
    const body = id ? { type: "Feature", id, properties: { datetime: `2026-12-11T${id.slice(1)}:00:00Z` }, assets: {} } : docs[url.slice(base.length)];
    return body ? new Response(JSON.stringify(body)) : new Response("", { status: 404 });
  };

  it("collects the items of every day catalog, in link order, and loads them", async () => {
    const [temp] = flattenCollections(await loadCatalog(`${base}catalog.json`, { fetch }));
    expect(temp!.itemLinks).toEqual([`${base}temp/h00/h00.json`, `${base}temp/h01/h01.json`, `${base}temp/h02/h02.json`, `${base}temp/h03/h03.json`]);
    const items = await loadItems(temp!, { fetch });
    expect(items.map((i) => i.id)).toEqual(["h00", "h01", "h02", "h03"]);
  });
});
