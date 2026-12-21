import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchLike } from "../catalog/load";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { ItemDetails } from "../data/ItemDetails";
import { Legend, MapLegend } from "./Legend";
import { CollectionLayer } from "./layers";
import { MapProblems } from "./MapProblems";

const BASE = "https://proj.test/";
const COG = "image/tiff; application=geotiff; profile=cloud-optimized";
const MISSING = "The catalog doesn't list this raster's projection, so it can't be drawn on the map.";

// Each test names its own files: what a file's header says is remembered for the life of the page.
let run = 0;
let files: Record<string, number> = {};

const raster = (id: string, title: string, asset: Record<string, unknown>) => ({
  type: "Collection",
  id,
  title,
  description: title,
  extent: { spatial: { bbox: [[-1, -1, 1, 1]] }, temporal: { interval: [[null, null]] } },
  links: [],
  assets: { data: { type: COG, roles: ["data"], ...asset } },
});

/** A catalog of rasters: `listed` gives each its projection fields, and `files` what each file's own header says. */
function catalog(listed: Record<string, Record<string, unknown>>): FetchLike {
  const docs: Record<string, unknown> = {
    "catalog.json": {
      type: "Catalog",
      id: "root",
      description: "x",
      links: Object.keys(listed).map((id) => ({ rel: "child", href: `./${id}/collection.json` })),
    },
    ...Object.fromEntries(
      Object.entries(listed).map(([id, fields]) => [`${id}/collection.json`, raster(id, `Relief ${id}`, { href: `./${id}-${run}.tif`, ...fields })]),
    ),
  };
  return async (input) => {
    const doc = docs[String(input).slice(BASE.length)];
    return doc ? new Response(JSON.stringify(doc)) : new Response("", { status: 404 });
  };
}

/** A TIFF header whose GeoKeys name one projected system. */
function header(epsg: number): ArrayBuffer {
  const bytes = new Uint8Array(64);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, 0x4949);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 1, true);
  view.setUint16(10, 34735, true);
  view.setUint16(12, 3, true);
  view.setUint32(14, 8, true);
  view.setUint32(18, 32, true);
  [1, 1, 0, 1, 3072, 0, 1, epsg].forEach((value, i) => view.setUint16(32 + i * 2, value, true));
  return bytes.buffer;
}

const container = document.createElement("div");
container.innerHTML = '<div class="maplibregl-ctrl-top-left"></div>';

/** Enough of a MapLibre map for a layer and an overlay. */
function fakeMap() {
  const sources = new Map<string, unknown>();
  const layers = new Map<string, { id: string }>();
  return {
    sources,
    layers,
    getContainer: () => container,
    getStyle: () => ({ layers: [] }),
    addSource: (id: string, s: unknown) => sources.set(id, s),
    getSource: (id: string) => sources.get(id),
    removeSource: (id: string) => sources.delete(id),
    addLayer: (l: { id: string }) => layers.set(l.id, l),
    getLayer: (id: string) => layers.get(id),
    removeLayer: (id: string) => layers.delete(id),
    moveLayer: () => {},
    setPaintProperty: () => {},
    setLayoutProperty: () => {},
    setFilter: () => {},
    isSourceLoaded: () => true,
    on: () => {},
    off: () => {},
  };
}

function UseMap({ map, onValue }: { map: unknown; onValue: (v: PortolanContextValue) => void }) {
  const ctx = usePortolan();
  useEffect(() => {
    ctx.setMap(map as MapLibreMap);
  }, [ctx.setMap, map]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    onValue(ctx);
  });
  return null;
}

beforeEach(() => {
  run += 1;
  files = {};
  document.body.append(container);
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  // The files themselves: each answers a range request with the header its name stands for.
  vi.stubGlobal("fetch", async (input: string) => {
    const name = String(input).split("/").pop()!.replace(`-${run}.tif`, "");
    const epsg = files[name];
    if (!epsg) return new Response("", { status: 404 });
    return new Response(header(epsg), { status: 206 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a raster with no projection in the catalog", () => {
  it("is drawn when the file is Web Mercator", async () => {
    files = { webmerc: 3857 };
    const map = fakeMap();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={catalog({ webmerc: {} })} initialVisible={["webmerc"]}>
        <UseMap map={map} onValue={(v) => (ctx = v)} />
        <CollectionLayer collectionId="webmerc" />
      </PortolanProvider>,
    );
    await waitFor(() => expect([...map.sources.values()]).toEqual([expect.objectContaining({ url: `cog://${BASE}webmerc/webmerc-${run}.tif` })]));
    // Its header has been read by now, and changed nothing.
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(map.layers.size).toBe(1);
    expect(ctx.problems.webmerc).toBeUndefined();
  });

  it("is taken off the map, with the reason, when the file is in another projection", async () => {
    files = { utm: 32618 };
    const map = fakeMap();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={catalog({ utm: {} })} initialVisible={["utm"]}>
        <UseMap map={map} onValue={(v) => (ctx = v)} />
        <CollectionLayer collectionId="utm" />
        <Legend />
        <MapProblems />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.problems.utm).toBe(MISSING));
    await waitFor(() => expect(map.layers.size).toBe(0));
    expect(ctx.renderedLayers.utm).toBeUndefined();

    // The legend names the layer and says why, where its symbols would be.
    const block = (await screen.findByRole("heading", { name: "Relief utm", level: 3 })).closest("section")!;
    expect(within(block).getByText(MISSING)).toBeTruthy();
    expect(screen.queryByText("No layers on")).toBeNull();

    // And a notice over the map says the same, until it is dismissed.
    const notice = container.querySelector(".rgl-mapproblems .rgl-notice")!;
    expect(notice.textContent).toContain("Relief utm");
    expect(notice.textContent).toContain(MISSING);
    fireEvent.click(within(notice as HTMLElement).getByRole("button", { name: "Dismiss" }));
    expect(container.querySelector(".rgl-mapproblems .rgl-notice")).toBeNull();
  });

  it("is said once over the map: the legend card there leaves it to the notice", async () => {
    files = { utm: 32618 };
    const map = fakeMap();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={catalog({ utm: {} })} initialVisible={["utm"]}>
        <UseMap map={map} onValue={(v) => (ctx = v)} />
        <CollectionLayer collectionId="utm" />
        <MapLegend defaultOpen />
        <MapProblems />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.problems.utm).toBe(MISSING));
    await waitFor(() => expect(container.querySelector(".rgl-mapproblems .rgl-notice")).toBeTruthy());
    expect(screen.getAllByText(MISSING)).toHaveLength(1);
    // With nothing else on, the legend card isn't there at all.
    expect(container.querySelector(".rgl-maplegend")).toBeNull();
  });

  it("is drawn as before when the file doesn't say, or can't be read", async () => {
    const map = fakeMap();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={catalog({ silent: {} })} initialVisible={["silent"]}>
        <UseMap map={map} onValue={(v) => (ctx = v)} />
        <CollectionLayer collectionId="silent" />
      </PortolanProvider>,
    );
    await waitFor(() => expect(map.layers.size).toBe(1));
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(map.layers.size).toBe(1);
    expect(ctx.problems.silent).toBeUndefined();
  });

  it("stops a time series whose steps are in another projection", async () => {
    files = { h0: 32633, h1: 32633 };
    const times = ["2026-12-08T00:00:00Z", "2026-12-08T01:00:00Z"];
    const docs: Record<string, unknown> = {
      "catalog.json": { type: "Catalog", id: "root", description: "x", links: [{ rel: "child", href: "./series/collection.json" }] },
      "series/collection.json": {
        type: "Collection",
        id: "series",
        description: "Hourly",
        extent: { spatial: { bbox: [[-1, -1, 1, 1]] }, temporal: { interval: [times] } },
        links: times.map((_, i) => ({ rel: "item", href: `./h${i}.json` })),
        assets: {},
      },
      ...Object.fromEntries(
        times.map((t, i) => [
          `series/h${i}.json`,
          {
            type: "Feature",
            id: `h${i}`,
            properties: { datetime: t },
            assets: { data: { href: `./h${i}-${run}.tif`, type: COG, roles: ["data"] } },
            links: [],
          },
        ]),
      ),
    };
    const map = fakeMap();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider
        catalogUrl={`${BASE}catalog.json`}
        fetch={async (input) => {
          const doc = docs[String(input).slice(BASE.length)];
          return doc ? new Response(JSON.stringify(doc)) : new Response("", { status: 404 });
        }}
        initialVisible={["series"]}
        initialTime={times[0]}
      >
        <UseMap map={map} onValue={(v) => (ctx = v)} />
        <CollectionLayer collectionId="series" />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.problems.series).toBe(MISSING));
    await waitFor(() => expect(map.layers.size).toBe(0));
    // Moving to the next step doesn't bring the layers back.
    act(() => ctx.setTime(times[1]!));
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(map.layers.size).toBe(0);
    expect(ctx.problems.series).toBe(MISSING);
  });
});

describe("MapProblems", () => {
  it("leaves a layer that is drawn alone, whatever it reported", async () => {
    const map = fakeMap();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={catalog({ a: { "proj:code": "EPSG:3857" } })} initialVisible={["a"]}>
        <UseMap map={map} onValue={(v) => (ctx = v)} />
        <MapProblems />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.status).toBe("ready"));
    act(() => {
      ctx.setRenderedLayers("a", [{ id: "x", type: "raster", source: "x" }]);
      ctx.setProblem("a", "Couldn't draw step 3");
    });
    expect(container.querySelector(".rgl-mapproblems")).toBeNull();
    act(() => ctx.setRenderedLayers("a", null));
    expect(container.querySelector(".rgl-mapproblems .rgl-notice")!.textContent).toContain("Couldn't draw step 3");
  });
});

describe("a dataset page for a raster the map can't draw", () => {
  const page = (listed: Record<string, Record<string, unknown>>, id: string) =>
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={catalog(listed)}>
        <ItemDetails collectionId={id} headingLevel={1} onOpenInMap={() => {}} />
      </PortolanProvider>,
    );

  it("says its projection isn't listed, in place of View", async () => {
    files = { utm: 32618 };
    page({ utm: {} }, "utm");
    expect(await screen.findByText(MISSING)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "View" })).toBeNull();
  });

  it("keeps View for a Web Mercator file", async () => {
    files = { webmerc: 3857 };
    page({ webmerc: {} }, "webmerc");
    expect(await screen.findByRole("button", { name: "View" })).toBeTruthy();
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(screen.getByRole("button", { name: "View" })).toBeTruthy();
    expect(screen.queryByText(MISSING)).toBeNull();
  });

  it("names a projection the map doesn't know, without opening the file", async () => {
    const fetched = vi.fn<(url: string) => Promise<Response>>(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetched);
    page({ odd: { "proj:code": "EPSG:2263" } }, "odd");
    expect(await screen.findByText("This raster is in EPSG:2263, a projection the map doesn't know.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "View" })).toBeNull();
    expect(fetched.mock.calls.filter(([url]) => String(url).endsWith(".tif"))).toEqual([]);
  });

  it("says nothing on a page without a map, and doesn't open the file", async () => {
    const fetched = vi.fn<(url: string) => Promise<Response>>(async () => new Response(header(32618), { status: 206 }));
    vi.stubGlobal("fetch", fetched);
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={catalog({ utm: {} })}>
        <ItemDetails collectionId="utm" headingLevel={1} />
      </PortolanProvider>,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Relief utm" })).toBeTruthy();
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(screen.queryByText(MISSING)).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });
});
