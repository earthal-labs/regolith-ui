import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { FetchLike } from "../catalog/load";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { CollectionLayer } from "./layers";
import { CatalogTimeSlider } from "./TimeSlider";

afterEach(cleanup);

const BASE = "https://ts.test/";
const TIMES = ["2026-12-08T00:00:00Z", "2026-12-08T01:00:00Z", "2026-12-08T02:00:00Z", "2026-12-08T03:00:00Z"];
const COG = "image/tiff; application=geotiff; profile=cloud-optimized";

const docs: Record<string, unknown> = {
  "catalog.json": { type: "Catalog", id: "root", description: "x", links: [{ rel: "child", href: "./forecast/collection.json" }] },
  "forecast/collection.json": {
    type: "Collection",
    id: "forecast",
    description: "Hourly",
    extent: { spatial: { bbox: [[-1, -1, 1, 1]] }, temporal: { interval: [[TIMES[0], TIMES[3]]] } },
    links: TIMES.map((_, i) => ({ rel: "item", href: `./h${i}.json` })),
    assets: {},
  },
  ...Object.fromEntries(
    TIMES.map((t, i) => [
      `forecast/h${i}.json`,
      {
        type: "Feature",
        id: `h${i}`,
        properties: { datetime: t },
        assets: { data: { href: `./h${i}.tif`, type: COG, roles: ["data"], "proj:code": "EPSG:3857" } },
        links: [],
      },
    ]),
  ),
};
const fetchDocs: FetchLike = async (input) => {
  const doc = docs[String(input).slice(BASE.length)];
  return doc ? new Response(JSON.stringify(doc)) : new Response("", { status: 404 });
};

/** Enough of a MapLibre map for layers: sources load at once, and paint changes are recorded. */
function fakeMap() {
  const sources = new Map<string, unknown>();
  const layers = new Map<string, { id: string; type: string; paint: Record<string, unknown> }>();
  const map = {
    sources,
    layers,
    getStyle: () => ({ layers: [] }),
    addSource: (id: string, s: unknown) => sources.set(id, s),
    getSource: (id: string) => sources.get(id),
    removeSource: (id: string) => sources.delete(id),
    addLayer: (l: { id: string; type: string }) => layers.set(l.id, { ...l, paint: {} }),
    getLayer: (id: string) => layers.get(id),
    removeLayer: (id: string) => layers.delete(id),
    moveLayer: () => {},
    setPaintProperty: (id: string, prop: string, v: unknown) => {
      layers.get(id)!.paint[prop] = v;
    },
    setLayoutProperty: () => {},
    setFilter: () => {},
    isSourceLoaded: () => true,
    on: () => {},
    off: () => {},
  };
  return map;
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

const shownHref = (map: ReturnType<typeof fakeMap>) =>
  [...map.layers.values()]
    .filter((l) => l.paint["raster-opacity"] === 1)
    .map((l) => (map.sources.get((l as unknown as { source: string }).source) as { url: string }).url);

describe("TimeSeriesLayer through CollectionLayer", () => {
  it("shows the current step, prefetches the next ones hidden, and swaps on time change", async () => {
    const map = fakeMap();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fetchDocs} initialTime={TIMES[0]}>
        <UseMap map={map} onValue={(v) => (ctx = v)} />
        <CollectionLayer collectionId="forecast" />
      </PortolanProvider>,
    );
    await waitFor(() => expect(shownHref(map)).toEqual([`cog://${BASE}forecast/h0.tif`]));
    // The current step and two ahead are on the map; only the current one is visible.
    expect(map.layers.size).toBe(3);
    // The layer reports what it drew in a state update of its own, which lands a moment after the map changes.
    await waitFor(() => expect(ctx.renderedLayers.forecast).toHaveLength(1));

    act(() => ctx.setTime(TIMES[1]!));
    await waitFor(() => expect(shownHref(map)).toEqual([`cog://${BASE}forecast/h1.tif`]));
    // Step 0 goes once the fade is over; steps 1 to 3 stay.
    await waitFor(() => expect(map.layers.size).toBe(3));
    expect([...map.sources.values()].map((s) => (s as { url: string }).url).sort()).toEqual([1, 2, 3].map((i) => `cog://${BASE}forecast/h${i}.tif`));
  });

  it("CatalogTimeSlider appears for a visible time series and starts at the latest step", async () => {
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fetchDocs}>
        <UseMap map={fakeMap()} onValue={(v) => (ctx = v)} />
        <CatalogTimeSlider />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.status).toBe("ready"));
    expect(screen.queryByRole("slider")).toBeNull();
    act(() => ctx.setVisible("forecast", true));
    await waitFor(() => expect(screen.getByRole("slider")).toBeTruthy());
    await waitFor(() => expect(ctx.time).toBe(new Date(TIMES[3]!).toISOString()));
  });
});
