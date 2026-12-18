import { describe, expect, it } from "vitest";
import { basemapKind, basemapOrigins, basemapRequestAllowed, cleanBasemapSettings, cleanBasemapSpecs, rasterTilesStyle, tileTemplate } from "./basemaps";
import { pmtilesBasemapStyle } from "./protomaps";
import { viewerConfig } from "./viewer";
import { mapFields } from "../portal/engine";

describe("basemap specs", () => {
  it("tell a basemap's kind from its address", () => {
    expect(basemapKind("https://example.gov/world.pmtiles")).toBe("pmtiles");
    expect(basemapKind("/basemaps/region.pmtiles?v=2")).toBe("pmtiles");
    expect(basemapKind("https://tiles.example.gov/{z}/{x}/{y}.png")).toBe("tiles");
    expect(basemapKind("https://wmts.example.gov/layer/default/3857/{TileMatrix}/{TileRow}/{TileCol}.png")).toBe("tiles");
    expect(basemapKind("https://example.gov/style.json")).toBe("style");
  });

  it("turn WMTS placeholders into the ones the map reads", () => {
    expect(tileTemplate("https://x/{TileMatrix}/{TileRow}/{TileCol}.jpeg")).toBe("https://x/{z}/{y}/{x}.jpeg");
    expect(rasterTilesStyle({ url: "https://x/{z}/{x}/{y}.png", attribution: "© Example" }).sources.basemap).toMatchObject({
      type: "raster",
      tiles: ["https://x/{z}/{x}/{y}.png"],
      attribution: "© Example",
    });
  });

  it("keep only well-formed basemaps, first of each id", () => {
    const list = cleanBasemapSpecs([
      { id: "a", title: "Region", url: "https://example.gov/a.pmtiles", flavor: "dark", extra: 1 },
      { id: "a", title: "Again", url: "https://example.gov/b.pmtiles" },
      { id: "b", title: "Insecure", url: "http://example.gov/b.json" },
      { id: "c", title: "", url: "https://example.gov/c.json" },
      { id: "bad id", title: "Spaces", url: "https://example.gov/d.json" },
      { id: "e", title: "Uploaded", url: "/basemaps/e.pmtiles", glyphs: "javascript:alert(1)" },
      { id: "f", title: "Uploaded", url: "/basemaps/f.pmtiles" },
      "nonsense",
    ]);
    expect(list).toEqual([
      { id: "a", title: "Region", url: "https://example.gov/a.pmtiles", flavor: "dark" },
      { id: "f", title: "Uploaded", url: "/basemaps/f.pmtiles" },
    ]);
    expect(cleanBasemapSettings({ basemaps: [], default: "a", allowOnline: false })).toEqual({ basemaps: [], default: "a", allowOnline: false });
    expect(cleanBasemapSettings("no")).toBeUndefined();
  });

  it("are read from a catalog's viewer settings", () => {
    const config = viewerConfig({ "regolith:viewer": { basemaps: { allowOnline: false, basemaps: [{ id: "own", title: "Own", url: "/own.pmtiles" }] } } });
    expect(config.basemaps).toEqual({ allowOnline: false, basemaps: [{ id: "own", title: "Own", url: "/own.pmtiles" }] });
  });

  it("accept a bare list in the Portolan browser's shape", () => {
    const list = [
      { title: "Grey relief", url: "https://maps.example/styles/grey.json" },
      { title: "Aerial", raster: true, attribution: "© Example", tiles: ["https://wmts.example/{z}/{x}/{y}.jpeg"] },
    ];
    expect(cleanBasemapSettings(list)).toEqual({
      basemaps: [
        { id: "grey-relief", title: "Grey relief", url: "https://maps.example/styles/grey.json" },
        { id: "aerial", title: "Aerial", url: "https://wmts.example/{z}/{x}/{y}.jpeg", kind: "tiles", attribution: "© Example" },
      ],
    });
  });

  it("are checked by the portal engine", () => {
    expect(mapFields({ basemaps: [{ id: "own", title: "Own", url: "https://example.gov/own.pmtiles" }], allowOnlineBasemaps: false })).toEqual({
      basemaps: [{ id: "own", title: "Own", url: "https://example.gov/own.pmtiles" }],
      allowOnlineBasemaps: false,
    });
    expect(() => mapFields({ basemaps: [{ id: "own", title: "Own", url: "ftp://example.gov/x" }] })).toThrow(/https/);
  });
});

describe("the online guard", () => {
  const allowed = new Set(["https://site.example", "https://data.example"]);
  const base = "https://site.example/app/";
  it("lets through this site, the catalog's host, data URLs and data-layer requests", () => {
    expect(basemapRequestAllowed("https://site.example/basemaps/x.pmtiles", "Source", allowed, base)).toBe(true);
    expect(basemapRequestAllowed("/basemaps/style.json", "Style", allowed, base)).toBe(true);
    expect(basemapRequestAllowed("data:application/json,{}", "Style", allowed, base)).toBe(true);
    expect(basemapRequestAllowed("https://elsewhere.example/a.tif", "Image", allowed, base)).toBe(true);
  });
  it("refuses basemap requests to any other host", () => {
    expect(basemapRequestAllowed("https://tiles.openfreemap.org/styles/positron", "Style", allowed, base)).toBe(false);
    expect(basemapRequestAllowed("https://fonts.example/{fontstack}/0-255.pbf", "Glyphs", allowed, base)).toBe(false);
    expect(basemapRequestAllowed("https://tiles.example/1/2/3.png", "Tile", allowed, base)).toBe(false);
  });
  it("collects the hosts the organization's own basemaps use", () => {
    expect(basemapOrigins([{ id: "a", title: "A", url: "https://tiles.city.example/a.pmtiles", glyphs: "/fonts/{fontstack}/{range}.pbf" }], base)).toEqual([
      "https://tiles.city.example",
      "https://site.example",
    ]);
  });
});

describe("a PMTiles basemap", () => {
  it("draws from the file, with labels in the given language when fonts are allowed", async () => {
    const style = await pmtilesBasemapStyle({ url: "https://example.gov/world.pmtiles", flavor: "dark" }, { lang: "de-CH" });
    expect(style.sources.basemap).toMatchObject({ type: "vector", url: "pmtiles://https://example.gov/world.pmtiles" });
    expect(style.glyphs).toMatch(/\{fontstack\}/);
    expect(style.layers.some((l) => l.type === "symbol")).toBe(true);
    expect(JSON.stringify(style.layers)).toContain("name:de");
  });
  it("has no labels and asks nothing of an outside host when online basemaps are off and it names no fonts", async () => {
    const style = await pmtilesBasemapStyle({ url: "/basemaps/world.pmtiles" }, { allowOnline: false, base: "https://site.example/" });
    expect(style.glyphs).toBeUndefined();
    expect(style.sprite).toBeUndefined();
    expect(style.layers.some((l) => l.type === "symbol")).toBe(false);
    expect(style.sources.basemap).toMatchObject({ url: "pmtiles://https://site.example/basemaps/world.pmtiles" });
  });
});
