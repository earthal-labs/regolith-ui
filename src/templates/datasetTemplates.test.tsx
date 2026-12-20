// The templates about one dataset (DataViewerApp, TimeViewerApp, DashboardApp): where their map opens, what stands
// around it, and what their compact header shares with the site bar (the language menu, the site's banner).
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";

// The map itself needs WebGL: a stand-in records the bounds each template hands it.
const mapBounds: unknown[] = [];
vi.mock("../components/Map", () => ({
  DEFAULT_BASEMAP: "x",
  Map: ({ label, bounds }: { label: string; bounds?: unknown; children?: ReactNode }) => {
    mapBounds.push(bounds);
    return <div role="region" aria-label={label} />;
  },
}));
vi.mock("../catalog/geoparquet", () => ({
  readGeoParquetCached: async () => ({
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { SITE_NAME: "Franklin Park", DISTRICT: "Dorchester", ACRES: 500 },
        geometry: { type: "Point", coordinates: [-71.09, 42.3] },
      },
      {
        type: "Feature",
        properties: { SITE_NAME: "Boston Common", DISTRICT: "Central", ACRES: 50 },
        geometry: { type: "Point", coordinates: [-71.06, 42.35] },
      },
    ],
  }),
}));

const { DashboardApp } = await import("./DashboardApp");
const { DataViewerApp } = await import("./DataViewerApp");
const { TimeViewerApp } = await import("./TimeViewerApp");

afterEach(() => {
  cleanup();
  mapBounds.length = 0;
  localStorage.clear();
});

const catalog = { catalogUrl: `${BASE}catalog.json`, fetch: fixtureFetch };
const PARKS = "boundaries/boston-open-space";
const PARKS_EXTENT = [-71.190913, 42.227891, -70.874864, 42.396534];
const SCENES = "raster/sample-scenes";
const SCENES_EXTENT = [-78.869179, 23.611024, -76.6578, 25.510302];

const templates: [string, (bounds?: [number, number, number, number]) => ReactNode, number[]][] = [
  ["DataViewerApp", (bounds) => <DataViewerApp {...catalog} collectionId={PARKS} bounds={bounds} />, PARKS_EXTENT],
  ["DashboardApp", (bounds) => <DashboardApp {...catalog} collectionId={PARKS} bounds={bounds} />, PARKS_EXTENT],
  ["TimeViewerApp", (bounds) => <TimeViewerApp {...catalog} collectionId={SCENES} bounds={bounds} />, SCENES_EXTENT],
];

describe("a template about one dataset", () => {
  it.each(templates)("%s opens its map on the dataset, once the catalog says where it is", async (_name, app, extent) => {
    render(app());
    // The page is up before the catalog: the map has no bounds yet, and gets the dataset's extent when it is known.
    expect(mapBounds[0]).toBeUndefined();
    await waitFor(() => expect(mapBounds.at(-1)).toEqual(extent));
  });

  it.each(templates)("%s opens where the app says, when it says", async (_name, app) => {
    render(app([1, 2, 3, 4]));
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).not.toBe("Catalog"));
    expect(mapBounds.length).toBeGreaterThan(0);
    for (const bounds of mapBounds) expect(bounds).toEqual([1, 2, 3, 4]);
  });
});

describe("DataViewerApp", () => {
  it("names the page after the dataset, with its licence, a filter and the table of its rows", async () => {
    render(<DataViewerApp {...catalog} collectionId={PARKS} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Boston Open Space" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Data map" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Filter" })).toBeTruthy();
    expect(await screen.findByRole("searchbox", { name: "Search rows" })).toBeTruthy();
    expect(await screen.findByText("Franklin Park")).toBeTruthy();
  });
});

describe("DashboardApp", () => {
  it("shows the headline figures and a chart for each column asked for, following the map by default", async () => {
    render(
      <DashboardApp
        {...catalog}
        collectionId={PARKS}
        title="Parks"
        statColumn="ACRES"
        statUnit="acres"
        statLabel="area"
        charts={[{ column: "DISTRICT", title: "Parks by district" }]}
      />,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Parks" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "In view" })).toBeTruthy();
    const stats = document.querySelector(".rgl-stats") as HTMLElement;
    await waitFor(() => expect(within(stats).getByText("Features").nextElementSibling!.textContent).toBe("2"));
    expect(within(stats).getByText("Total area").nextElementSibling!.textContent).toBe("550 acres");
    const chart = screen.getByRole("figure", { name: "Parks by district" });
    expect(
      within(chart)
        .getAllByRole("row")
        .slice(1)
        .map((r) => r.textContent),
    ).toEqual(["Dorchester1", "Central1"]);
    expect(screen.getByRole("combobox", { name: "Find a place" })).toBeTruthy();
  });

  it("summarises the whole dataset when it doesn't follow the map", async () => {
    render(<DashboardApp {...catalog} collectionId={PARKS} followMap={false} />);
    expect(await screen.findByRole("heading", { name: "Summary" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "In view" })).toBeNull();
  });
});

describe("TimeViewerApp", () => {
  it("has the map, the files at the current time and a slider over the given times", async () => {
    const times = ["2026-07-01T00:00:00.000Z", "2026-07-01T06:00:00.000Z", "2026-07-01T12:00:00.000Z"];
    render(<TimeViewerApp {...catalog} collectionId={SCENES} times={times} timeLabel="Forecast hour" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Sample raster scenes" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Time map" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Files at this time" })).toBeTruthy();
    expect(await screen.findByRole("slider", { name: "Forecast hour" })).toBeTruthy();
  });
});

describe("the compact header", () => {
  it("has the language menu, and the page follows the language picked from it", async () => {
    render(<DashboardApp {...catalog} collectionId={PARKS} />);
    expect(await screen.findByRole("heading", { name: "In view" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Language" }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Deutsch" }));
    expect(await screen.findByRole("heading", { name: "Im Kartenausschnitt" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sprache" })).toBeTruthy();
  });

  it("opens in the site's language and offers only the site's languages", async () => {
    render(<DataViewerApp {...catalog} collectionId={PARKS} site={{ site: { language: "de", languages: ["de", "fr"] } }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Sprache" }));
    expect((await screen.findAllByRole("menuitemradio")).map((m) => m.textContent)).toEqual(["Deutsch", "Français"]);
  });

  it("has no language menu where the site switches it off", async () => {
    render(<DataViewerApp {...catalog} collectionId={PARKS} site={{ site: { languageMenu: false } }} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Boston Open Space" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Language" })).toBeNull();
  });

  it("shows the site's banner under it, as the site bar does", async () => {
    render(<TimeViewerApp {...catalog} collectionId={SCENES} site={{ banner: { message: "Maintenance on Friday evening." } }} />);
    expect(await screen.findByText("Maintenance on Friday evening.")).toBeTruthy();
    cleanup();
    render(<TimeViewerApp {...catalog} collectionId={SCENES} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Sample raster scenes" })).toBeTruthy();
    expect(document.querySelector(".rgl-sitebanner")).toBeNull();
  });
});
