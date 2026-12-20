// A saved web map, and a dataset on its own, open to look at: the author's layers and tools, nothing that changes the
// map, and one way into the workspace (Edit for the people who may save it, Open in Map for everyone else).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import type { WebMap } from "../catalog/webmap";
import { createMemoryWebMaps } from "../webmap/adapter";
import { useWebMapSession, type WebMapSession } from "../webmap/session";
import { CatalogExplorerApp, webMapPageUrl } from "./CatalogExplorerApp";
import { CatalogPortalApp } from "./CatalogPortalApp";

// The map itself needs WebGL; the bar and the tools around it don't.
vi.mock("../components/Map", () => ({
  DEFAULT_BASEMAP: "x",
  Map: ({ label }: { label: string; children?: ReactNode }) => <div role="region" aria-label={label} />,
}));

// jsdom has <dialog> but not showModal(): open it the way a browser would.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
});

const COUNTIES = "boundaries/us-counties";
const COUNTRIES = "reference/natural-earth-countries";
const pat = { id: "pat", name: "Pat Publisher" };
const vic = { id: "vic", name: "Vic Viewer" };
const parks: WebMap = { version: 1, title: "Parks", basemap: null, layers: [{ collection: COUNTRIES }, { collection: COUNTIES, title: "Counties" }] };
const mapsOf = (who: { id: string; name: string } | undefined, map: WebMap = parks) =>
  createMemoryWebMaps({ owner: who, maps: [{ id: "m1", map, owner: pat }] });

const tools = async () => within(await screen.findByRole("navigation", { name: "Map tools" }, { timeout: 5000 }));
/** The bar's actions, top to bottom: buttons and links alike. */
const names = () => [...screen.getByRole("navigation", { name: "Map tools" }).querySelectorAll(".rgl-action")].map((el) => el.textContent);
const explorer = (props: Partial<Parameters<typeof CatalogExplorerApp>[0]>) => (
  <CatalogExplorerApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} webMap="m1" {...props} />
);

describe("a saved web map", () => {
  it("opens to look at: the legend first, no Data panel, no Save, and nothing in Layers that changes the map", async () => {
    render(explorer({ webMaps: mapsOf(pat) }));
    const bar = await tools();
    await waitFor(() => expect(bar.queryByRole("link", { name: "Edit" })).toBeTruthy());
    expect(bar.queryByRole("button", { name: "Save" })).toBeNull();
    expect(bar.queryByRole("button", { name: "Data" })).toBeNull();
    expect(names().slice(0, 2)).toEqual(["Legend", "Layers"]);
    expect(bar.getByRole("button", { name: "Share" })).toBeTruthy();

    fireEvent.click(bar.getByRole("button", { name: "Layers" }));
    await waitFor(() => expect(screen.getAllByRole("switch").length).toBe(2));
    expect(screen.queryByRole("button", { name: "Add data" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Reorder/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Options for Counties/ }));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Zoom to", "Opacity"]);
  });

  it("is named in the header, and switching a layer off is not an unsaved change", async () => {
    render(explorer({ webMaps: mapsOf(pat) }));
    const bar = await tools();
    expect(screen.getByText("Parks")).toBeTruthy();
    fireEvent.click(bar.getByRole("button", { name: "Layers" }));
    const [first] = await screen.findAllByRole("switch");
    fireEvent.click(first!);
    await waitFor(() => expect(screen.getAllByRole("switch").filter((s) => s.getAttribute("aria-checked") === "true").length).toBe(1));
    expect(screen.queryByText("Unsaved changes")).toBeNull();
    // Leaving the page never asks.
    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(false);
  });

  it("has Edit for the people who may save it, and Open in Map for everyone else: both lead to the workspace", async () => {
    render(explorer({ webMaps: mapsOf(pat) }));
    const edit = await waitFor(async () => (await tools()).getByRole("link", { name: "Edit" }));
    expect(edit.getAttribute("href")).toBe("/?webmap=m1&edit=1");
    expect(screen.queryByRole("link", { name: "Open in Map" })).toBeNull();
    cleanup();

    for (const who of [vic, undefined]) {
      render(explorer({ webMaps: mapsOf(who) }));
      const open = await waitFor(async () => (await tools()).getByRole("link", { name: "Open in Map" }));
      expect(open.getAttribute("href")).toBe("/?webmap=m1&edit=1");
      expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
      cleanup();
    }
  });

  it("offers the tools its author chose, and every tool in the workspace", async () => {
    // The Data panel would put the whole catalog beside a map that is its author's: it is never one of the tools.
    const curated: WebMap = { ...parks, tools: ["catalog", "legend", "measure"] };
    render(explorer({ webMaps: mapsOf(pat, curated) }));
    await tools();
    await waitFor(() => expect(names()).toEqual(["Legend", "Measure", "Share", "Edit", "Show labels"]));
    cleanup();

    render(explorer({ webMaps: mapsOf(pat, curated), edit: true }));
    const workspace = await tools();
    await waitFor(() => expect(workspace.queryByRole("button", { name: "Save" })).toBeTruthy());
    expect(names()).toEqual(["Layers", "Basemap", "Legend", "Bookmarks", "Filter", "Measure", "Details", "Downloads", "Share", "Save", "More", "Show labels"]);
  });
});

describe("the workspace", () => {
  it("opens with `edit`: Add data, Save and no way back into itself", async () => {
    render(explorer({ webMaps: mapsOf(pat), edit: true }));
    const bar = await tools();
    await waitFor(() => expect(bar.queryByRole("button", { name: "Save" })).toBeTruthy());
    expect(bar.queryByRole("link", { name: "Edit" })).toBeNull();
    expect(names()[0]).toBe("Layers");
    expect(await screen.findByRole("button", { name: "Add data" })).toBeTruthy();
    // The saved map as others see it is one press away.
    fireEvent.click(bar.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("button", { name: "View map" })).toBeTruthy();
  });

  it("opens from the page address: ?webmap=<id>&edit=1", async () => {
    history.replaceState(null, "", "/?webmap=m1&edit=1");
    render(explorer({ webMaps: mapsOf(pat), webMap: undefined }));
    const bar = await tools();
    await waitFor(() => expect(bar.queryByRole("button", { name: "Save" })).toBeTruthy());
    expect(bar.queryByRole("link", { name: "Edit" })).toBeNull();
    cleanup();

    // Without `edit`, the same address opens the map to look at.
    history.replaceState(null, "", "/?webmap=m1");
    render(explorer({ webMaps: mapsOf(pat), webMap: undefined }));
    await waitFor(async () => expect((await tools()).queryByRole("link", { name: "Edit" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("keeps a map just saved from it, also when the app passes the new id back", async () => {
    let session!: WebMapSession;
    function Probe() {
      const s = useWebMapSession()!;
      useEffect(() => {
        session = s;
      });
      return null;
    }
    const webMaps = createMemoryWebMaps({ owner: pat });
    function App() {
      const [id, setId] = useState<string | null>(null);
      return (
        <CatalogExplorerApp
          catalogUrl={`${BASE}catalog.json`}
          fetch={fixtureFetch}
          webMaps={webMaps}
          webMap={id}
          onMapSaved={(record) => setId(record.id)}
          extraTools={[{ id: "probe", label: "Probe", icon: () => null, content: <Probe /> }]}
        />
      );
    }
    render(<App />);
    const bar = await tools();
    fireEvent.click(bar.getByRole("button", { name: "Probe" }));
    await waitFor(() => expect(session?.status).toBe("ready"));
    const saved = await act(() => session.saveAs({ title: "Mine" }));
    await waitFor(() => expect(session.id).toBe(saved.id));
    expect(session.viewOnly).toBe(false);
    expect((await tools()).getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("hands out the address that opens the map to look at, from Share", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    history.replaceState(null, "", "/map.html?webmap=m1&edit=1");
    render(explorer({ webMaps: mapsOf(pat), webMap: undefined }));
    const bar = await tools();
    await waitFor(() => expect(bar.queryByRole("button", { name: "Save" })).toBeTruthy());
    fireEvent.click(bar.getByRole("button", { name: "Share" }));
    fireEvent.click(await screen.findByRole("button", { name: "Copy link to this view" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${location.origin}/map.html?webmap=m1`));
  });

  it("writes addresses that open a map to look at, or to change", () => {
    history.replaceState(null, "", "/map.html?lang=de&webmap=old&edit=1#map=4.00/10.00000/20.00000");
    expect(webMapPageUrl("m 1")).toBe("/map.html?lang=de&webmap=m+1#map=4.00/10.00000/20.00000");
    expect(webMapPageUrl("m1", true)).toBe("/map.html?lang=de&webmap=m1&edit=1#map=4.00/10.00000/20.00000");
    expect(webMapPageUrl(null, true)).toBe("/map.html?lang=de#map=4.00/10.00000/20.00000");
  });
});

describe("the portal's map page", () => {
  const portal = (props: Partial<Parameters<typeof CatalogPortalApp>[0]> = {}) => (
    <CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} {...props} />
  );
  const tabs = () =>
    within(screen.getByRole("navigation", { name: "Site" }))
      .getAllByRole("link")
      .map((a) => a.textContent);

  it("shows a dataset on its own in the same view-only map, with the site's tabs", async () => {
    history.replaceState(null, "", `/#map=${encodeURIComponent(COUNTIES)}`);
    render(portal());
    const bar = await tools();
    await waitFor(() => expect(names().slice(0, 2)).toEqual(["Legend", "Layers"]));
    expect(bar.queryByRole("button", { name: "Save" })).toBeNull();
    expect(bar.queryByRole("button", { name: "Data" })).toBeNull();
    // Share has the link to this page, which is the dataset's map.
    fireEvent.click(bar.getByRole("button", { name: "Share" }));
    expect(await screen.findByRole("button", { name: "Copy link to this view" })).toBeTruthy();
    // Without a map page there is no workspace to open it in.
    expect(bar.queryByRole("link", { name: "Open in Map" })).toBeNull();
    expect(tabs()).toEqual(["Catalog"]);
    // That dataset, and only it, is on the map.
    fireEvent.click(bar.getByRole("button", { name: "Layers" }));
    const switches = await screen.findAllByRole("switch");
    expect(switches.map((s) => s.getAttribute("aria-checked"))).toEqual(["true"]);
    expect(screen.queryByRole("button", { name: "Add data" })).toBeNull();
    // A visitor can switch it off: nothing switches it back on.
    fireEvent.click(switches[0]!);
    await waitFor(() => expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false"));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
  });

  it("leads from a dataset into the site's Map workspace, with the dataset as a layer", async () => {
    history.replaceState(null, "", `/#map=${encodeURIComponent(COUNTIES)}`);
    render(portal({ mapHref: "./map.html?lang=de#old" }));
    const open = await waitFor(async () => (await tools()).getByRole("link", { name: "Open in Map" }));
    expect(open.getAttribute("href")).toBe(`./map.html?lang=de#layers=${COUNTIES}`);
    expect(tabs()).toEqual(["Catalog", "Map"]);
  });

  it("shows a saved web map the same way", async () => {
    history.replaceState(null, "", "/#map=m1");
    render(portal({ webMaps: mapsOf(vic) }));
    const bar = await tools();
    await waitFor(() => expect(names().slice(0, 2)).toEqual(["Legend", "Layers"]));
    expect(bar.queryByRole("button", { name: "Save" })).toBeNull();
    fireEvent.click(bar.getByRole("button", { name: "Layers" }));
    await waitFor(() => expect(screen.getAllByRole("switch").length).toBe(2));
    expect(screen.queryByRole("button", { name: "Add data" })).toBeNull();
    expect(await screen.findByRole("region", { name: "Parks" })).toBeTruthy();
  });
});
