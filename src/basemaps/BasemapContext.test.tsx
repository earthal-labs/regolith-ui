import { cleanup, render, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { BasemapProvider, SiteBasemapSettings, useBasemaps, type BasemapContextValue } from "./BasemapContext";
import { styleOrigins, type BasemapSettings } from "../catalog/basemaps";

afterEach(cleanup);

const urlOf = (r: unknown) => (r as { url: string }).url;

let ctx: BasemapContextValue | null = null;
function Probe() {
  const value = useBasemaps();
  useEffect(() => {
    ctx = value;
  });
  return null;
}

const own: BasemapSettings = {
  basemaps: [
    { id: "city", title: "City", url: "https://tiles.city.example/base.pmtiles", flavor: "dark" },
    { id: "ortho", title: "Ortho", url: "https://wmts.city.example/{z}/{x}/{y}.png" },
  ],
};

describe("BasemapProvider", () => {
  it("offers the organization's basemaps first, then the public ones, and opens on a public one by default", () => {
    render(
      <BasemapProvider settings={own}>
        <Probe />
      </BasemapProvider>,
    );
    expect(ctx!.options.map((o) => o.id)).toEqual(["city", "ortho", "positron", "liberty", "bright", "none"]);
    expect(ctx!.defaultId).toBe("positron");
    expect(ctx!.allowOnline).toBe(true);
    expect(ctx!.guard()).toBeUndefined();
  });

  it("with online basemaps off, hides public ones and answers outside requests with nothing", () => {
    render(
      <BasemapProvider settings={{ ...own, allowOnline: false }}>
        <Probe />
      </BasemapProvider>,
    );
    expect(ctx!.options.map((o) => o.id)).toEqual(["city", "ortho", "none"]);
    expect(ctx!.defaultId).toBe("city");
    const guard = ctx!.guard()!;
    expect(urlOf(guard("https://tiles.openfreemap.org/styles/positron", "Style" as never))).toMatch(/^data:application\/json/);
    expect(urlOf(guard("https://protomaps.github.io/basemaps-assets/fonts/a.pbf", "Glyphs" as never))).toMatch(/^data:/);
    expect(urlOf(guard("https://tiles.city.example/base.pmtiles", "Source" as never))).toBe("https://tiles.city.example/base.pmtiles");
    // Data layers are not basemap requests: the guard leaves them alone.
    expect(urlOf(guard("https://data.example/layer.pmtiles", "Unknown" as never))).toBe("https://data.example/layer.pmtiles");
  });

  it("lets Organization > Site settings win over props and the catalog, and waits for them", () => {
    render(
      <BasemapProvider catalogSettings={{ default: "liberty" }} settings={own} awaitSite>
        <Probe />
        <SiteBasemapSettings settings="pending" />
      </BasemapProvider>,
    );
    expect(ctx!.ready).toBe(false);
    expect(ctx!.defaultId).toBe("liberty");
    cleanup();
    render(
      <BasemapProvider catalogSettings={{ default: "liberty" }} settings={own} awaitSite>
        <Probe />
        <SiteBasemapSettings settings={{ default: "ortho", allowOnline: false }} />
      </BasemapProvider>,
    );
    expect(ctx!.ready).toBe(true);
    expect(ctx!.defaultId).toBe("ortho");
    expect(ctx!.options.some((o) => o.online)).toBe(false);
  });

  it("falls back to no basemap when online ones are off and the organization has none", async () => {
    render(
      <BasemapProvider settings={{ allowOnline: false }}>
        <Probe />
      </BasemapProvider>,
    );
    await act(async () => {});
    expect(ctx!.options.map((o) => o.id)).toEqual(["none"]);
    expect(ctx!.defaultId).toBe("none");
  });
});

describe("a listed style that keeps its tiles elsewhere", () => {
  const files: Record<string, unknown> = {
    "https://maps.example/styles/base.json": {
      version: 8,
      sprite: "https://icons.example/sprite",
      glyphs: "https://fonts.example/{fontstack}/{range}.pbf",
      sources: {
        roads: { type: "vector", url: "https://maps.example/tiles.json" },
        photo: { type: "raster", tiles: ["https://photo.example/{z}/{x}/{y}.jpeg"] },
      },
      layers: [],
    },
    "https://maps.example/tiles.json": { tilejson: "2.2.0", tiles: ["https://vector.example/{z}/{x}/{y}.pbf"] },
  };
  const fakeFetch = (async (url: string) =>
    files[url] ? new Response(JSON.stringify(files[url])) : new Response("", { status: 404 })) as unknown as typeof fetch;

  it("finds every host the style loads from, one TileJSON deep", async () => {
    expect((await styleOrigins("https://maps.example/styles/base.json", fakeFetch)).sort()).toEqual([
      "https://fonts.example",
      "https://icons.example",
      "https://maps.example",
      "https://photo.example",
      "https://vector.example",
    ]);
    expect(await styleOrigins("https://maps.example/missing.json", fakeFetch)).toEqual([]);
  });

  it("with online basemaps off, lets those hosts through once the style is opened, and nothing else", async () => {
    vi.stubGlobal("fetch", fakeFetch);
    try {
      render(
        <BasemapProvider settings={{ basemaps: [{ id: "base", title: "Base", url: "https://maps.example/styles/base.json" }], allowOnline: false }}>
          <Probe />
        </BasemapProvider>,
      );
      const guard = ctx!.guard()!;
      expect(urlOf(guard("https://photo.example/1/0/0.jpeg", "Tile" as never))).toMatch(/^data:/);
      const option = ctx!.options.find((o) => o.id === "base")!;
      await act(async () => {
        expect(await ctx!.styleOf(option)).toBe("https://maps.example/styles/base.json");
      });
      expect(urlOf(guard("https://photo.example/1/0/0.jpeg", "Tile" as never))).toBe("https://photo.example/1/0/0.jpeg");
      expect(urlOf(guard("https://vector.example/1/0/0.pbf", "Tile" as never))).toBe("https://vector.example/1/0/0.pbf");
      expect(urlOf(guard("https://tiles.openfreemap.org/planet/1/0/0.pbf", "Tile" as never))).toMatch(/^data:/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
