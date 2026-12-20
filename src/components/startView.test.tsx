// Where a map opens: its own props, then the app's start view (the site's area, the provider's `view`, the catalog's
// `"regolith:viewer".view`, the area the catalog's datasets cover together), then the built-in fallback. MapLibre is
// replaced by a recorder.
import { cleanup, render, waitFor } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PortolanProvider, usePortolan } from "../context/PortolanContext";
import { Map } from "./Map";

interface FakeMap {
  options: { center?: unknown; zoom?: number; bounds?: unknown; fitBoundsOptions?: unknown };
  camera: { lng: number; lat: number; zoom: number };
  jumps: unknown[];
  fits: unknown[];
}
const maps: FakeMap[] = [];

vi.mock("maplibre-gl", () => {
  class Control {}
  class FakeMapLibre {
    options: FakeMap["options"];
    camera: FakeMap["camera"];
    jumps: unknown[] = [];
    fits: unknown[] = [];
    handlers: Record<string, (() => void)[]> = {};
    constructor(options: FakeMap["options"]) {
      this.options = options;
      const [lng, lat] = (options.center as [number, number]) ?? [0, 0];
      this.camera = { lng, lat, zoom: options.zoom ?? 0 };
      maps.push(this);
      // The style arrives a moment after the map is made, as in a browser.
      setTimeout(() => (this.handlers.load ?? []).forEach((h) => h()), 0);
    }
    on(event: string, handler: () => void) {
      (this.handlers[event] ??= []).push(handler);
    }
    once(event: string, handler: () => void) {
      this.on(event, handler);
    }
    off() {}
    addControl() {}
    remove() {}
    isStyleLoaded() {
      return false;
    }
    loaded() {
      return true;
    }
    setTransformRequest() {}
    getContainer() {
      return document.createElement("div");
    }
    getBounds() {
      return { getWest: () => -1, getSouth: () => -1, getEast: () => 1, getNorth: () => 1 };
    }
    getCenter() {
      return { lng: this.camera.lng, lat: this.camera.lat };
    }
    getZoom() {
      return this.camera.zoom;
    }
    jumpTo(view: { center: [number, number]; zoom: number }) {
      this.jumps.push(view);
      this.camera = { lng: view.center[0], lat: view.center[1], zoom: view.zoom };
    }
    fitBounds(bounds: unknown, options: unknown) {
      this.fits.push([bounds, options]);
    }
  }
  return { Map: FakeMapLibre, NavigationControl: Control, ScaleControl: Control, FullscreenControl: Control, GeolocateControl: Control };
});
vi.mock("../protocols", () => ({ registerProtocols: () => {} }));
vi.mock("./mapLocale", () => ({ mapLocale: () => ({}), relabelMap: () => {}, localizeBasemapLabels: () => {}, forgetBasemapLabels: () => {} }));

afterEach(() => {
  cleanup();
  maps.length = 0;
});

const ROOT = "https://data.test/catalog.json";
const HARBOUR = [4, 51.85, 4.6, 52.05];
const catalogWith = (viewer: unknown) => async () =>
  new Response(JSON.stringify({ type: "Catalog", id: "root", stac_version: "1.1.0", description: "", links: [], "regolith:viewer": viewer }));
const plain = catalogWith(undefined);

type Box = [number, number, number, number];
const BOSTON: Box = [-71.19, 42.23, -70.87, 42.4];
const PROVINCES: Box = [3.31, 50.75, 7.23, 53.58];
/** A catalog with one dataset per box, each a child of the root; `more` adds fields to a dataset by id. */
const catalogOf =
  (boxes: Record<string, Box>, viewer?: unknown, more: Record<string, Record<string, unknown>> = {}) =>
  async (input: RequestInfo | URL) => {
    const id = /\/([^/]+)\/collection\.json$/.exec(String(input))?.[1];
    const links = Object.keys(boxes).map((key) => ({ rel: "child", href: `./${key}/collection.json` }));
    const json = id
      ? {
          type: "Collection",
          id,
          stac_version: "1.1.0",
          description: "",
          license: "CC0-1.0",
          links: [],
          ...more[id],
          extent: { spatial: { bbox: [boxes[id]] } },
        }
      : { type: "Catalog", id: "root", stac_version: "1.1.0", description: "", links, "regolith:viewer": viewer };
    return new Response(JSON.stringify(json));
  };
/** Draws its children once the catalog has been read, as the templates do. */
function WhenRead({ children }: { children: ReactNode }) {
  return usePortolan().status === "ready" ? children : null;
}
/** The site's own area, as Organization > Site passes it in. */
function SiteArea({ bbox }: { bbox: Box }) {
  const { setSiteStartView } = usePortolan();
  useEffect(() => setSiteStartView({ bbox }), [bbox, setSiteStartView]);
  return null;
}

describe("where a map opens", () => {
  it("opens on the provider's view when it has no place of its own", () => {
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={plain} view={{ center: [8.2, 46.8], zoom: 7 }}>
        <Map />
      </PortolanProvider>,
    );
    expect(maps[0]!.options).toMatchObject({ center: [8.2, 46.8], zoom: 7 });
    expect(maps[0]!.options.bounds).toBeUndefined();
  });

  it("fits a box, and lets the map's own centre, zoom or bounds win", () => {
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={plain} view={{ bbox: HARBOUR as [number, number, number, number] }}>
        <Map />
        <Map center={[10, 10]} />
        <Map bounds={[0, 0, 1, 1]} />
      </PortolanProvider>,
    );
    expect(maps[0]!.options.bounds).toEqual(HARBOUR);
    expect(maps[1]!.options).toMatchObject({ center: [10, 10], zoom: 3 });
    expect(maps[1]!.options.bounds).toBeUndefined();
    expect(maps[2]!.options.bounds).toEqual([0, 0, 1, 1]);
    // A box someone chose is fitted as it is, however small.
    expect(maps[0]!.options.fitBoundsOptions).toEqual({ padding: 24 });
    expect(maps[2]!.options.fitBoundsOptions).toEqual({ padding: 24 });
  });

  it("opens on the area the catalog's datasets cover together when nothing says where", async () => {
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={catalogOf({ boston: BOSTON, provinces: PROVINCES })}>
        <WhenRead>
          <Map />
        </WhenRead>
      </PortolanProvider>,
    );
    await waitFor(() => expect(maps.length).toBe(1));
    expect(maps[0]!.options.bounds).toEqual([-71.19, 42.23, 7.23, 53.58]);
    // No closer than a neighbourhood, so a catalog of one point doesn't open at the deepest zoom.
    expect(maps[0]!.options.fitBoundsOptions).toEqual({ padding: 24, maxZoom: 14 });
    await new Promise((r) => setTimeout(r, 30));
    expect(maps[0]!.jumps).toEqual([]);
    expect(maps[0]!.fits).toEqual([]);
  });

  it("moves once to that area when the catalog arrives after the map", async () => {
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={catalogOf({ boston: BOSTON, provinces: PROVINCES })}>
        <Map />
      </PortolanProvider>,
    );
    expect(maps[0]!.options).toMatchObject({ center: [-98, 39], zoom: 3 });
    await waitFor(() => expect(maps[0]!.fits.length).toBe(1));
    expect(maps[0]!.fits[0]).toEqual([
      [
        [-71.19, 42.23],
        [7.23, 53.58],
      ],
      { padding: 24, maxZoom: 14, animate: false },
    ]);
  });

  it("lets the site's area, the app's view and the catalog's own view win over the datasets' area", async () => {
    const data = { boston: BOSTON, provinces: PROVINCES };
    const opened = async (view: ReactNode) => {
      render(view);
      await waitFor(() => expect(maps.length).toBe(1));
      const { options } = maps[0]!;
      cleanup();
      maps.length = 0;
      return options;
    };
    const own = await opened(
      <PortolanProvider catalogUrl={ROOT} fetch={catalogOf(data, { view: { center: [8.2, 46.8], zoom: 7 } })}>
        <WhenRead>
          <Map />
        </WhenRead>
      </PortolanProvider>,
    );
    expect(own).toMatchObject({ center: [8.2, 46.8], zoom: 7 });
    expect(own.bounds).toBeUndefined();
    const app = await opened(
      <PortolanProvider catalogUrl={ROOT} fetch={catalogOf(data, { view: { center: [8.2, 46.8], zoom: 7 } })} view={{ bbox: HARBOUR as Box }}>
        <WhenRead>
          <Map />
        </WhenRead>
      </PortolanProvider>,
    );
    expect(app.bounds).toEqual(HARBOUR);
    const site = await opened(
      <PortolanProvider catalogUrl={ROOT} fetch={catalogOf(data)} view={{ bbox: HARBOUR as Box }}>
        <SiteArea bbox={BOSTON} />
        <WhenRead>
          <Map />
        </WhenRead>
      </PortolanProvider>,
    );
    expect(site.bounds).toEqual(BOSTON);
    expect(site.fitBoundsOptions).toEqual({ padding: 24 });
  });

  it("leaves a dataset out of the area when the visitor may not open it", async () => {
    render(
      <PortolanProvider
        catalogUrl={ROOT}
        fetch={catalogOf({ boston: BOSTON, provinces: PROVINCES }, undefined, { provinces: { "regolith:access": "restricted" } })}
      >
        <WhenRead>
          <Map />
        </WhenRead>
      </PortolanProvider>,
    );
    await waitFor(() => expect(maps.length).toBe(1));
    expect(maps[0]!.options.bounds).toEqual(BOSTON);
  });

  it("keeps the built-in view for a catalog with no dataset that says where it is", async () => {
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={plain}>
        <Map />
      </PortolanProvider>,
    );
    expect(maps[0]!.options).toMatchObject({ center: [-98, 39], zoom: 3 });
    await new Promise((r) => setTimeout(r, 30));
    expect(maps[0]!.jumps).toEqual([]);
    expect(maps[0]!.fits).toEqual([]);
  });

  it("moves once, without animation, to a catalog's view that arrives after the map", async () => {
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={catalogWith({ bookmarks: [{ name: "Harbour", bbox: HARBOUR }], view: { bookmark: "harbour" } })}>
        <Map />
      </PortolanProvider>,
    );
    // The map opened before the catalog was read.
    expect(maps[0]!.options).toMatchObject({ center: [-98, 39], zoom: 3 });
    await waitFor(() => expect(maps[0]!.fits.length).toBe(1));
    expect(maps[0]!.fits[0]).toEqual([
      [
        [4, 51.85],
        [4.6, 52.05],
      ],
      { padding: 24, animate: false },
    ]);
  });

  it("leaves a map alone that a link or a person moved first", async () => {
    let release: () => void = () => {};
    const slow = async () => {
      await new Promise<void>((r) => (release = r));
      return catalogWith({ view: { center: [8.2, 46.8], zoom: 7 } })();
    };
    render(
      <PortolanProvider catalogUrl={ROOT} fetch={slow}>
        <Map />
      </PortolanProvider>,
    );
    // The map is up; something moves it (a shared link's view), then the catalog arrives.
    await new Promise((r) => setTimeout(r, 10));
    (maps[0] as unknown as { jumpTo: (v: unknown) => void }).jumpTo({ center: [1, 2], zoom: 9 });
    release();
    await new Promise((r) => setTimeout(r, 30));
    expect(maps[0]!.jumps).toEqual([{ center: [1, 2], zoom: 9 }]);
    expect(maps[0]!.fits).toEqual([]);
  });
});

// A template about one dataset passes the dataset's extent as `bounds`, and only knows it once the catalog has loaded.
describe("bounds that arrive after the map", () => {
  const shell = (bounds?: [number, number, number, number]) => (
    <PortolanProvider catalogUrl={ROOT} fetch={plain}>
      <Map bounds={bounds} />
    </PortolanProvider>
  );
  const live = () => new Promise((r) => setTimeout(r, 20));

  it("are fitted once, without animation", async () => {
    const view = render(shell());
    await live();
    expect(maps[0]!.fits).toEqual([]);
    view.rerender(shell([4, 51.85, 4.6, 52.05]));
    await waitFor(() => expect(maps[0]!.fits.length).toBe(1));
    expect(maps[0]!.fits[0]).toEqual([
      [
        [4, 51.85],
        [4.6, 52.05],
      ],
      { padding: 24, animate: false },
    ]);
    // Once: the same or other bounds on a later render leave the map where the reader has it.
    view.rerender(shell([4, 51.85, 4.6, 52.05]));
    view.rerender(shell([0, 0, 1, 1]));
    await live();
    expect(maps[0]!.fits.length).toBe(1);
    expect(maps.length).toBe(1);
  });

  it("win over a start view that arrived with them", async () => {
    let release: () => void = () => {};
    const slow = async () => {
      await new Promise<void>((r) => (release = r));
      return catalogWith({ view: { center: [8.2, 46.8], zoom: 7 } })();
    };
    const page = (bounds?: [number, number, number, number]) => (
      <PortolanProvider catalogUrl={ROOT} fetch={slow}>
        <Map bounds={bounds} />
      </PortolanProvider>
    );
    const view = render(page());
    await live();
    release();
    await waitFor(() => expect(maps[0]!.jumps.length).toBe(1));
    view.rerender(page([4, 51.85, 4.6, 52.05]));
    await waitFor(() => expect(maps[0]!.fits.length).toBe(1));
  });

  it("leave a map alone that a link or a person moved first", async () => {
    const view = render(shell());
    await live();
    (maps[0] as unknown as { jumpTo: (v: unknown) => void }).jumpTo({ center: [1, 2], zoom: 9 });
    view.rerender(shell([4, 51.85, 4.6, 52.05]));
    await live();
    expect(maps[0]!.fits).toEqual([]);
  });

  it("change nothing on a map that opened on its bounds", async () => {
    const view = render(shell([0, 0, 1, 1]));
    await live();
    expect(maps[0]!.options.bounds).toEqual([0, 0, 1, 1]);
    view.rerender(shell([4, 51.85, 4.6, 52.05]));
    await live();
    expect(maps[0]!.fits).toEqual([]);
  });
});
