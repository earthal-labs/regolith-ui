import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { catalogWebMaps, checkWebMap, isWebMap, parseWebMap, webMapCollection, type WebMap, type WebMapRecord } from "../catalog/webmap";
import { datasetFacts } from "../catalog/discovery";
import type { PortolanCatalog } from "../catalog/types";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { createPortalEngine } from "../portal/engine";
import { seedPortalState } from "../portal/memory";
import { LayerList } from "../tools/LayerList";
import { createHttpWebMaps, createMemoryWebMaps } from "./adapter";
import { useWebMapSession, WebMapSessionProvider, type WebMapSession } from "./session";
import { MapLayersPanel } from "./AddData";
import type { FetchLike } from "../catalog/load";

// jsdom has <dialog> but not showModal(): open it the way a browser would.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};

/** The fixtures, plus one collection on another server: the counties under another id. */
const OTHER = "https://other.test/stac/counties-copy/collection.json";
const withOther: FetchLike = async (url, init) => {
  if (String(url) !== OTHER) return fixtureFetch(url, init);
  const res = await fixtureFetch(`${BASE}boundaries/us-counties/collection.json`);
  const json = await res.json();
  json.id = "counties-copy";
  json.title = "Counties from elsewhere";
  json.links = [];
  // Asset hrefs become absolute so they still point at the fixtures.
  for (const a of Object.values(json.assets as Record<string, { href: string }>)) a.href = new URL(a.href, `${BASE}boundaries/us-counties/`).href;
  return new Response(JSON.stringify(json), { status: 200, headers: { "content-type": "application/json" } });
};

afterEach(cleanup);

const COUNTIES = "boundaries/us-counties";
const COUNTRIES = "reference/natural-earth-countries";

const catalogWith = (raw: Record<string, unknown>, title = "Sample"): PortolanCatalog => ({ id: "c", title, url: BASE, catalogs: [], collections: [], raw });

describe("parseWebMap", () => {
  it("keeps what is well formed and drops the rest", () => {
    const map = parseWebMap({
      title: "  Counties  ",
      summary: "",
      tags: ["a", "a", " b ", 3],
      view: { center: [190, 40], zoom: 30, bearing: 0, pitch: -1 },
      basemap: "javascript:alert(1)",
      layers: [
        { collection: COUNTIES, opacity: 0.5, visible: false, title: "C", symbology: { type: "single", color: "#ff0000" } },
        { collection: COUNTIES },
        { nope: 1 },
      ],
      bookmarks: [
        { name: "x", bbox: [0, 1, 2, 3] },
        { name: "bad", bbox: [0, 3, 2, 1] },
      ],
      tools: ["layers", "nope", "layers"],
      extra: "ignored",
    });
    expect(map).toEqual({
      version: 1,
      title: "Counties",
      tags: ["a", "b"],
      view: { center: [-170, 40], zoom: 24 },
      layers: [{ collection: COUNTIES, opacity: 0.5, visible: false, title: "C", symbology: { type: "single", color: "#ff0000" } }],
      bookmarks: [{ name: "x", bbox: [0, 1, 2, 3] }],
      tools: ["layers"],
    });
    expect(parseWebMap({ layers: [] })).toBeNull();
    expect(parseWebMap({ title: "x" })).toBeNull();
    expect(parseWebMap({ title: "x", layers: [], basemap: null })?.basemap).toBeNull();
  });

  it("checks a map before saving", () => {
    expect(checkWebMap({ title: " ", layers: [] })).toEqual({ error: "Give the map a title." });
    expect(checkWebMap({ title: "x", layers: [{ collection: "a", title: "y".repeat(300_000) }] })).toEqual({
      error: "The map is too large to save. Remove some layers or custom styles.",
    });
    expect(checkWebMap({ title: "x", layers: [] })).toEqual({ map: { version: 1, title: "x", layers: [] } });
  });
});

describe("catalog web maps", () => {
  it("reads regolith:webmaps, skipping bad and repeated entries", () => {
    const maps = catalogWebMaps(
      catalogWith({
        "regolith:webmaps": [
          { id: "a", title: "A", layers: [{ collection: COUNTIES }] },
          { id: "a", title: "Again", layers: [] },
          { id: "b", layers: [] },
          { title: "No id", layers: [] },
        ],
        "regolith:viewer": { visible: [COUNTRIES] },
      }),
    );
    expect(maps.map((m) => [m.id, m.map.title, m.source])).toEqual([["a", "A", "catalog"]]);
  });

  it("turns an older regolith:viewer into one map", () => {
    const [map] = catalogWebMaps(catalogWith({ "regolith:viewer": { visible: [COUNTIES], layers: [COUNTRIES, COUNTIES], tools: ["layers"] } }, "Weather"));
    expect(map).toEqual({
      id: "catalog-map",
      source: "catalog",
      map: {
        version: 1,
        title: "Weather map",
        layers: [{ collection: COUNTRIES, visible: false }, { collection: COUNTIES }],
        tools: ["layers"],
      },
    });
    expect(catalogWebMaps(catalogWith({ "regolith:viewer": { tools: ["layers"] } }))).toEqual([]);
  });

  it("lists a map as a collection of kind Map, with its owner and dates", () => {
    const record: WebMapRecord = {
      id: "m1",
      map: { version: 1, title: "Mine", summary: "One line", tags: ["t"], layers: [{ collection: COUNTIES }] },
      owner: { id: "u", name: "Pat" },
      created: "2026-12-01T00:00:00Z",
    };
    const c = webMapCollection(record, (id) => (id === COUNTIES ? ({ bbox: [-120, 30, -100, 45], thumbnail: "t.png" } as never) : undefined), BASE);
    expect(isWebMap(c)).toBe(true);
    expect(c.bbox).toEqual([-120, 30, -100, 45]);
    expect(c.thumbnail).toBe("t.png");
    expect(c.assets).toEqual([]);
    const facts = datasetFacts(c);
    expect([facts.kind, facts.publisher?.name, facts.created, c.keywords, c.description]).toEqual(["Map", "Pat", "2026-12-01T00:00:00Z", ["t"], "One line"]);
  });

  it("gives a catalog map without an owner or dates those of its layers, so its card reads like a dataset's", () => {
    const layer = (created: string, updated: string, temporal: [string | null, string | null], license = "CC-BY-4.0") =>
      ({ raw: { created, updated, contacts: [{ name: "Weather desk", roles: ["publisher"] }] }, license, temporal }) as never;
    const layers: Record<string, never> = {
      a: layer("2026-11-02T00:00:00Z", "2026-12-01T00:00:00Z", ["2026-12-01T00:00:00Z", "2026-12-07T00:00:00Z"]),
      b: layer("2026-11-01T00:00:00Z", "2026-12-09T00:00:00Z", ["2026-12-02T00:00:00Z", "2026-12-09T00:00:00Z"]),
    };
    const record: WebMapRecord = {
      id: "catalog-map",
      source: "catalog",
      map: { version: 1, title: "Weather", layers: [{ collection: "a" }, { collection: "b" }] },
    };
    const c = webMapCollection(record, (id) => layers[id], BASE);
    const facts = datasetFacts(c);
    expect([facts.publisher?.name, facts.created, facts.updated, c.license, c.temporal]).toEqual([
      "Weather desk",
      "2026-11-01T00:00:00Z",
      "2026-12-09T00:00:00Z",
      "CC-BY-4.0",
      ["2026-12-01T00:00:00Z", "2026-12-09T00:00:00Z"],
    ]);
    // Layers with different licences give the map none; its own owner and dates win over its layers'.
    layers.b = layer("2026-11-01T00:00:00Z", "2026-12-09T00:00:00Z", ["2026-12-02T00:00:00Z", null], "MIT");
    const own = webMapCollection({ ...record, owner: { id: "u", name: "Pat" }, created: "2026-12-10T00:00:00Z" }, (id) => layers[id], BASE);
    expect([datasetFacts(own).publisher?.name, datasetFacts(own).created, own.license, own.temporal?.[1]]).toEqual([
      "Pat",
      "2026-12-10T00:00:00Z",
      undefined,
      null,
    ]);
  });

  it("pictures a map by its base layer, not an overlay drawn over it", () => {
    const pics: Record<string, string> = { temperature: "temp.png", wind: "wind.png", hidden: "hidden.png" };
    const record: WebMapRecord = {
      id: "m2",
      map: { version: 1, title: "Weather", layers: [{ collection: "hidden", visible: false }, { collection: "temperature" }, { collection: "wind" }] },
    };
    const c = webMapCollection(record, (id) => (pics[id] ? ({ thumbnail: pics[id] } as never) : undefined), BASE);
    expect(c.thumbnail).toBe("temp.png");
  });
});

describe("web map adapters", () => {
  it("memory: only the owner saves over or deletes, and stale saves are refused", async () => {
    const pat = { id: "pat", name: "Pat" };
    const a = createMemoryWebMaps({ owner: pat, maps: [{ id: "theirs", map: { version: 1, title: "T", layers: [] }, owner: { id: "sam" } }] });
    const mine = await a.create({ version: 1, title: "M", layers: [] });
    expect(mine.canEdit).toBe(true);
    expect((await a.get("theirs"))?.canEdit).toBe(false);
    await expect(a.update("theirs", { version: 1, title: "X", layers: [] })).rejects.toThrow(/owner/);
    await a.update(mine.id, { version: 1, title: "M2", layers: [] }, mine.revision);
    await expect(a.update(mine.id, { version: 1, title: "M3", layers: [] }, mine.revision)).rejects.toThrow(/Someone saved/);
    await a.remove(mine.id);
    expect((await a.list()).map((m) => m.id)).toEqual(["theirs"]);
    await expect(createMemoryWebMaps().create({ version: 1, title: "x", layers: [] })).rejects.toThrow(/Sign in/);
  });

  it("http: speaks the REST routes", async () => {
    const calls: string[] = [];
    const a = createHttpWebMaps({
      baseUrl: "/api/maps/",
      fetch: async (url, init) => {
        calls.push(`${init?.method} ${url} ${init?.body ?? ""}`);
        if (String(url).endsWith("/gone")) return new Response("", { status: 404 });
        if (init?.method === "PUT") return new Response(JSON.stringify({ message: "Stale" }), { status: 409 });
        return new Response(JSON.stringify(init?.method === "GET" && String(url).endsWith("/api/maps") ? { maps: [] } : { id: "x" }), { status: 200 });
      },
    });
    expect(await a.list()).toEqual([]);
    expect(await a.get("gone")).toBeNull();
    await a.create({ version: 1, title: "A", layers: [] });
    await expect(a.update("a b", { version: 1, title: "A", layers: [] }, 3)).rejects.toThrow("Stale");
    expect(calls).toEqual([
      "GET /api/maps ",
      "GET /api/maps/gone ",
      'POST /api/maps {"map":{"version":1,"title":"A","layers":[]}}',
      'PUT /api/maps/a%20b {"map":{"version":1,"title":"A","layers":[]},"revision":3}',
    ]);
  });
});

describe("portal engine item checks", () => {
  it("answers who may see and edit an item, for servers that serve items themselves", () => {
    const state = seedPortalState({
      users: [
        { id: "pat", role: "publisher", status: "active" },
        { id: "vic", role: "viewer", status: "active" },
      ],
      items: { m1: { owner: "pat", access: "private", groups: [] }, m2: { owner: "pat", access: "org", groups: [] } },
    });
    const pat = createPortalEngine(state, { userId: "pat" });
    const vic = createPortalEngine(state, { userId: "vic" });
    const nobody = createPortalEngine(state, { userId: null });
    expect([pat.canSeeItem("m1"), vic.canSeeItem("m1"), vic.canSeeItem("m2"), nobody.canSeeItem("m2")]).toEqual([true, false, true, false]);
    expect([pat.canEditItem("m1"), vic.canEditItem("m2"), pat.canEditItem("unknown")]).toEqual([true, false, false]);
  });
});

describe("WebMapSessionProvider", () => {
  let ctx: PortolanContextValue;
  let session: WebMapSession;
  function Probe() {
    const value = usePortolan();
    const s = useWebMapSession()!;
    useEffect(() => {
      ctx = value;
      session = s;
    });
    return null;
  }
  const saved: WebMap = {
    version: 1,
    title: "Two layers",
    basemap: null,
    layers: [{ collection: COUNTRIES, visible: false, opacity: 0.5 }, { collection: COUNTIES, title: "Counties" }, { collection: "gone/layer" }],
  };

  it("opens a map, tracks changes, saves over it and saves a copy", async () => {
    const adapter = createMemoryWebMaps({ owner: { id: "pat", name: "Pat" }, maps: [{ id: "m1", map: saved, owner: { id: "pat", name: "Pat" } }] });
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]} webMaps={adapter}>
        <WebMapSessionProvider id="m1">
          <LayerList choices={[COUNTRIES, COUNTIES]} />
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(session.status).toBe("ready"));
    expect(ctx.visible).toEqual([COUNTIES]);
    expect(ctx.titleOf(COUNTIES)).toBe("Counties");
    expect(ctx.opacity[COUNTRIES]).toBe(0.5);
    expect(ctx.basemap).toBeNull();
    expect(session.layers).toEqual([COUNTRIES, COUNTIES]);
    expect(session.missing).toEqual(["gone/layer"]);
    await waitFor(() => expect(session.canSave).toBe(true));
    expect(session.dirty).toBe(false);
    // Saved maps are listed beside the datasets, as kind "Map".
    await waitFor(() => expect(ctx.getCollection("m1")?.title).toBe("Two layers"));

    act(() => ctx.setVisible(COUNTRIES, true));
    await waitFor(() => expect(session.dirty).toBe(true));
    const out = await act(() => session.save());
    expect(out.map.layers).toEqual([
      { collection: COUNTIES, title: "Counties" },
      { collection: COUNTRIES, opacity: 0.5 },
    ]);
    expect(out.map.basemap).toBeNull();
    await waitFor(() => expect(session.dirty).toBe(false));

    // Removing a layer takes it out of the map, not just off the map.
    act(() => session.remove(COUNTIES));
    await waitFor(() => expect(session.layers).toEqual([COUNTRIES]));
    const copy = await act(() => session.saveAs({ title: "Copy" }));
    expect(copy.id).not.toBe("m1");
    expect(copy.map).toMatchObject({ title: "Copy", layers: [{ collection: COUNTRIES, opacity: 0.5 }] });
    await waitFor(() => expect(session.id).toBe(copy.id));
    expect((await adapter.list()).length).toBe(2);
  });

  it("starts empty, adds layers turned on from the catalog, and says when a map is missing", async () => {
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]}>
        <WebMapSessionProvider>
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(session.status).toBe("ready"));
    expect([session.layers, session.canSave, session.canCreate, session.saved.title]).toEqual([[], false, false, "Untitled map"]);
    act(() => ctx.setVisible(COUNTIES, true));
    await waitFor(() => expect(session.layers).toEqual([COUNTIES]));
    await waitFor(() => expect(session.dirty).toBe(true));
    cleanup();

    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]} webMaps={createMemoryWebMaps()}>
        <WebMapSessionProvider id="nope">
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(session.status).toBe("missing"));
  });

  it("offers Remove from map beside the switch for a web map's layers", async () => {
    const adapter = createMemoryWebMaps({ owner: { id: "pat" }, maps: [{ id: "m1", map: saved, owner: { id: "pat" } }] });
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]} webMaps={adapter}>
        <WebMapSessionProvider id="m1">
          <SessionLayers />
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(screen.getAllByRole("switch").length).toBe(2));
    fireEvent.click(screen.getByRole("button", { name: /Options for Counties/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove from map" }));
    await waitFor(() => expect(session.layers).toEqual([COUNTRIES]));
    expect(screen.getAllByRole("switch").length).toBe(1);
  });

  it("opens a map to look at: what a visitor switches is not an unsaved change, and leaving never asks", async () => {
    const adapter = createMemoryWebMaps({ owner: { id: "pat" }, maps: [{ id: "m1", map: saved, owner: { id: "pat" } }] });
    const leave = () => {
      const leaving = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(leaving);
      return leaving.defaultPrevented;
    };
    const { rerender } = render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]} webMaps={adapter}>
        <WebMapSessionProvider id="m1" viewOnly>
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(session.status).toBe("ready"));
    expect(session.viewOnly).toBe(true);
    act(() => ctx.setVisible(COUNTRIES, true));
    await waitFor(() => expect(ctx.visible).toEqual([COUNTIES, COUNTRIES]));
    expect(session.dirty).toBe(false);
    expect(leave()).toBe(false);
    // The same map, the same switches, in the workspace: now it is a change, and leaving asks.
    rerender(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]} webMaps={adapter}>
        <WebMapSessionProvider id="m1">
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(session.dirty).toBe(true));
    expect(session.viewOnly).toBe(false);
    expect(leave()).toBe(true);
  });

  it("opens a map given as a document, for a dataset on its own", async () => {
    const counties: WebMap = { version: 1, title: "Counties alone", layers: [{ collection: COUNTIES }] };
    const { rerender } = render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[COUNTRIES]}>
        <WebMapSessionProvider map={counties} viewOnly>
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(session.status).toBe("ready"));
    await waitFor(() => expect(ctx.visible).toEqual([COUNTIES]));
    expect([session.id, session.saved.title, session.layers, session.viewOnly]).toEqual([null, "Counties alone", [COUNTIES], true]);
    // The same document given again (an app renders often) doesn't open the map again over what the visitor did.
    act(() => ctx.setVisible(COUNTIES, false));
    rerender(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[COUNTRIES]}>
        <WebMapSessionProvider map={{ ...counties }} viewOnly>
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await new Promise((r) => setTimeout(r, 30));
    expect(ctx.visible).toEqual([]);
    // Another document opens.
    rerender(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[COUNTRIES]}>
        <WebMapSessionProvider map={{ version: 1, title: "Countries alone", layers: [{ collection: COUNTRIES }] }} viewOnly>
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.visible).toEqual([COUNTRIES]));
    expect(session.saved.title).toBe("Countries alone");
  });

  it("opens on the map's own view at once, also on a portal's map page (#map=<id>); a link's view (#map=zoom/lat/lng) wins", async () => {
    const withView: WebMap = { version: 1, title: "Placed", layers: [{ collection: COUNTIES }], view: { center: [-98.5, 39.5], zoom: 3.4 } };
    const open = async (hash: string, map: WebMap) => {
      history.replaceState(null, "", hash);
      const adapter = createMemoryWebMaps({ owner: { id: "pat" }, maps: [{ id: "m1", map, owner: { id: "pat" } }] });
      render(
        <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]} webMaps={adapter}>
          <WebMapSessionProvider id="m1" viewOnly>
            <Probe />
          </WebMapSessionProvider>
        </PortolanProvider>,
      );
      await waitFor(() => expect(session.status).toBe("ready"));
      const fake = { jumpTo: vi.fn(), fitBounds: vi.fn() };
      act(() => ctx.setMap(fake as unknown as MapLibreMap));
      await new Promise((r) => setTimeout(r, 30));
      cleanup();
      return fake;
    };
    try {
      // The portal's own address for a map page is not a view.
      const onPage = await open("#map=m1", withView);
      expect(onPage.jumpTo).toHaveBeenCalledWith({ center: [-98.5, 39.5], zoom: 3.4, bearing: 0, pitch: 0 });
      // Without a saved view the map fits its layers, without flying there.
      const fitted = await open("#map=m1", { ...withView, view: undefined });
      expect(fitted.fitBounds).toHaveBeenCalledTimes(1);
      expect(fitted.fitBounds.mock.calls[0]![1]).toMatchObject({ animate: false });
      // A shared link's view stays.
      const linked = await open("#map=5.00/40.00000/-100.00000&layers=boundaries/us-counties", withView);
      expect(linked.jumpTo).not.toHaveBeenCalled();
      expect(linked.fitBounds).not.toHaveBeenCalled();
    } finally {
      history.replaceState(null, "", location.pathname);
    }
  });
});

function SessionLayers() {
  const s = useWebMapSession()!;
  return <LayerList choices={s.layers} onRemove={s.remove} />;
}

describe("Add data", () => {
  let ctx: PortolanContextValue;
  let session: WebMapSession;
  function Probe() {
    const value = usePortolan();
    const s = useWebMapSession()!;
    useEffect(() => {
      ctx = value;
      session = s;
    });
    return null;
  }

  it("starts a new map empty, then adds from a catalog search", async () => {
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]}>
        <WebMapSessionProvider>
          <MapLayersPanel />
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    expect(await screen.findByRole("heading", { name: "No layers yet" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add data" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search the catalog" }), { target: { value: "counties" } });
    const list = screen.getByRole("list", { name: "Datasets" });
    expect(list.textContent).toMatch(/United States Counties/);
    expect(list.textContent).not.toMatch(/Netherlands/);
    fireEvent.click(screen.getByRole("button", { name: /Add United States Counties/ }));
    await waitFor(() => expect(session.layers).toEqual([COUNTIES]));
    expect(ctx.visible).toEqual([COUNTIES]);
    expect(screen.getByRole("list", { name: "Datasets" }).textContent).toMatch(/Added/);
  });

  it("adds a collection from a URL, saves its address, and loads it again when the map opens", async () => {
    const adapter = createMemoryWebMaps({ owner: { id: "pat" } });
    const view = render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={withOther} initialVisible={[]} webMaps={adapter}>
        <WebMapSessionProvider>
          <MapLayersPanel />
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await screen.findByRole("heading", { name: "No layers yet" });
    fireEvent.click(screen.getByRole("button", { name: "Add data" }));
    fireEvent.click(screen.getByRole("radio", { name: "URL" }));
    fireEvent.change(screen.getByRole("textbox", { name: "URL" }), { target: { value: "ftp://nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Use an http or https address.")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "URL" }), { target: { value: OTHER } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(session.layers).toEqual(["counties-copy"]));
    // Added from outside: on the map, but never listed as one of the catalog's datasets.
    expect(ctx.collections.find((c) => c.id === "counties-copy")?.raw["regolith:listed"]).toBe(false);
    const saved = await act(() => session.saveAs({ title: "Outside" }));
    expect(saved.map.layers).toEqual([{ collection: "counties-copy", url: OTHER }]);
    view.unmount();

    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={withOther} initialVisible={[]} webMaps={adapter}>
        <WebMapSessionProvider id={saved.id}>
          <Probe />
        </WebMapSessionProvider>
      </PortolanProvider>,
    );
    await waitFor(() => expect(session.status).toBe("ready"));
    expect(ctx.visible).toEqual(["counties-copy"]);
    expect(session.missing).toEqual([]);
  });
});
