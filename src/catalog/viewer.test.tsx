import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { PortolanProvider, usePortolan } from "../context/PortolanContext";
import { LayerList } from "../tools/LayerList";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { loadCatalog, pruneCatalog } from "./load";
import { catalogStartView, resolveStartView, viewerConfig } from "./viewer";

afterEach(cleanup);

const ROOT = "https://data.test/catalog.json";
const collection = (id: string, title: string) => ({ type: "Collection", id, title, stac_version: "1.1.0", description: "", links: [], assets: {} });
const files: Record<string, unknown> = {
  [ROOT]: {
    type: "Catalog",
    id: "root",
    title: "Root",
    stac_version: "1.1.0",
    description: "",
    links: [
      { rel: "child", href: "./grid/collection.json" },
      { rel: "child", href: "./forecast/collection.json" },
      { rel: "child", href: "./roads/collection.json" },
    ],
    "regolith:viewer": { visible: ["grid/temp", "forecast/counties", "missing"], layers: ["grid/temp", "forecast/counties", "roads"] },
  },
  "https://data.test/grid/collection.json": collection("grid/temp", "Temperature grid"),
  "https://data.test/forecast/collection.json": collection("forecast/counties", "County forecast"),
  "https://data.test/roads/collection.json": collection("roads", "Roads"),
};
const fetch = async (url: string) => (url in files ? new Response(JSON.stringify(files[url])) : new Response("", { status: 404 }));

function Visible({ onValue }: { onValue: (v: string[]) => void }) {
  const { visible, status } = usePortolan();
  useEffect(() => {
    if (status === "ready") onValue(visible);
  });
  return null;
}

describe("viewerConfig", () => {
  it("reads and cleans regolith:viewer", () => {
    const config = viewerConfig({
      "regolith:viewer": {
        visible: ["a", 3, ""],
        tools: ["layers", "nope", "measure", "layers"],
        header: { export: false, share: "no" },
        bookmarks: [{ name: "Austin", bbox: [-97.94, 30.13, -97.56, 30.52] }, { name: "bad", bbox: [1, 2] }, { bbox: [0, 0, 1, 1] }],
      },
    });
    expect(config).toEqual({
      visible: ["a"],
      tools: ["layers", "measure"],
      header: { export: false },
      bookmarks: [{ name: "Austin", bbox: [-97.94, 30.13, -97.56, 30.52] }],
    });
  });

  it("reads where maps open, dropping what is malformed", () => {
    const view = (v: unknown) => viewerConfig({ "regolith:viewer": { view: v } }).view;
    expect(view({ center: [8.2, 46.8], zoom: 7.3 })).toEqual({ center: [8.2, 46.8], zoom: 7.3 });
    expect(view({ bbox: [4, 51.85, 4.6, 52.05], extra: 1 })).toEqual({ bbox: [4, 51.85, 4.6, 52.05] });
    expect(view({ bookmark: " Harbour " })).toEqual({ bookmark: "Harbour" });
    expect(view({ center: [8.2, 146.8], zoom: 99 })).toBeUndefined();
    expect(view({ zoom: 4 })).toBeUndefined();
    expect(view("Harbour")).toBeUndefined();
  });

  it("works a start view out: a bookmark by name, then a box, then a centre and zoom", () => {
    const bookmarks = [{ name: "Harbour", bbox: [4, 51.85, 4.6, 52.05] as [number, number, number, number] }];
    expect(resolveStartView({ bookmark: "harbour", bbox: [0, 0, 1, 1] }, bookmarks)).toEqual({ bbox: [4, 51.85, 4.6, 52.05] });
    // An unknown bookmark falls back to the rest of the view.
    expect(resolveStartView({ bookmark: "Nowhere", bbox: [0, 0, 1, 1] }, bookmarks)).toEqual({ bbox: [0, 0, 1, 1] });
    expect(resolveStartView({ center: [8.2, 46.8] })).toEqual({ center: [8.2, 46.8], zoom: 3 });
    expect(resolveStartView({ bookmark: "Nowhere" }, bookmarks)).toBeUndefined();
    expect(resolveStartView(undefined)).toBeUndefined();
  });

  it("is empty without the field or with a malformed one", () => {
    expect(viewerConfig(null)).toEqual({});
    expect(viewerConfig({ "regolith:viewer": [] })).toEqual({});
    expect(viewerConfig({ "regolith:viewer": "x" })).toEqual({});
  });
});

describe("catalogStartView", () => {
  const reference = () => loadCatalog(`${BASE}catalog.json`, { fetch: fixtureFetch });

  it("fits the box around the datasets, at any depth, and no closer than a neighbourhood", async () => {
    const two = pruneCatalog(await reference(), (c) => c.id === "boundaries/boston-open-space" || c.id === "mirror/san-francisco-addresses");
    expect(catalogStartView(two)).toEqual({ bbox: [-122.510927, 37.708391, -70.874864, 42.396534], maxZoom: 14 });
  });

  it("leaves out datasets that reach round the world when others are smaller", async () => {
    // The reference catalog holds the world's countries and places, and counties with islands on both sides of the
    // antimeridian. Its six smaller datasets, from San Francisco to Europe, decide where maps open.
    expect(catalogStartView(await reference())?.bbox).toEqual([-122.510927, 23.564991, 46.5, 71.5]);
  });

  it("opens on the whole of a catalog whose every dataset reaches round the world", async () => {
    const catalog = await reference();
    expect(catalogStartView(pruneCatalog(catalog, (c) => c.id.startsWith("reference/")))?.bbox).toEqual([-180, -90, 180, 83.64513]);
    expect(catalogStartView(pruneCatalog(catalog, (c) => c.id === "boundaries/us-counties"))?.bbox).toEqual([-179.146711, -14.548699, 179.77847, 71.387815]);
  });

  it("counts a box written across the antimeridian as reaching round the world", async () => {
    const catalog = await reference();
    const islands = catalog.catalogs[1]!.collections.find((c) => c.id === "boundaries/netherlands-provinces")!;
    const crossing = {
      ...catalog,
      catalogs: [],
      collections: [{ ...islands, id: "islands", bbox: [172, -48, -176, -34] as [number, number, number, number] }],
    };
    expect(catalogStartView(crossing)?.bbox).toEqual([-180, -48, 180, -34]);
    expect(catalogStartView({ ...crossing, collections: [...crossing.collections, islands] })?.bbox).toEqual(islands.bbox);
  });

  it("has nothing to say for a catalog with no dataset that says where it is", async () => {
    const catalog = await reference();
    expect(catalogStartView(pruneCatalog(catalog, () => false))).toBeUndefined();
    const placeless = pruneCatalog(catalog, (c) => c.id === "boundaries/boston-open-space");
    placeless.catalogs.forEach((g) => g.collections.forEach((c) => delete c.bbox));
    expect(catalogStartView(placeless)).toBeUndefined();
  });
});

describe("catalog-chosen opening layers", () => {
  it("turns on the catalog's visible layers, skipping unknown ids", async () => {
    let seen: string[] = [];
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={fetch}>
        <Visible onValue={(v) => (seen = v)} />
      </PortolanProvider>,
    );
    await waitFor(() => expect(seen).toEqual(["grid/temp", "forecast/counties"]));
  });

  it("lets initialVisible win, even when empty", async () => {
    let seen: string[] | null = null;
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={fetch} initialVisible={[]}>
        <Visible onValue={(v) => (seen = v)} />
      </PortolanProvider>,
    );
    await waitFor(() => expect(seen).toEqual([]));
  });
});

describe("LayerList choices", () => {
  it("lists layers on the map with switches, then the other choices switched off", async () => {
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={fetch}>
        <LayerList choices={["grid/temp", "forecast/counties", "roads"]} />
      </PortolanProvider>,
    );
    const roads = await screen.findByRole("switch", { name: "Show Roads on the map" });
    expect(roads.getAttribute("aria-checked") ?? String((roads as HTMLInputElement).checked)).toMatch(/false/);
    const titles = () => [...document.querySelectorAll(".rgl-layerrow__title")].map((e) => e.textContent);
    expect(titles()).toEqual(["County forecast", "Temperature grid", "Roads"]);
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
    // Switching layers on and off never moves them in the list (since v0.6.3).
    fireEvent.click(roads);
    await waitFor(() => expect(document.querySelectorAll(".rgl-layerrow[data-off]").length).toBe(0));
    expect(titles()).toEqual(["County forecast", "Temperature grid", "Roads"]);
    fireEvent.click(screen.getByRole("switch", { name: "Show Temperature grid on the map" }));
    await waitFor(() => expect(document.querySelectorAll(".rgl-layerrow[data-off]").length).toBe(1));
    expect(titles()).toEqual(["County forecast", "Temperature grid", "Roads"]);
    fireEvent.click(screen.getByRole("switch", { name: "Show Temperature grid on the map" }));
    await waitFor(() => expect(document.querySelectorAll(".rgl-layerrow[data-off]").length).toBe(0));
    expect(titles()).toEqual(["County forecast", "Temperature grid", "Roads"]);
  });
});
