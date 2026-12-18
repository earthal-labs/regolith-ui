import { cleanup, render, act } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useEffect } from "react";
import { BasemapProvider, SiteBasemapSettings, useBasemaps, type BasemapContextValue } from "./BasemapContext";
import type { BasemapSettings } from "../catalog/basemaps";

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
