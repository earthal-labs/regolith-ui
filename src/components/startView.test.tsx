// Where a map opens: its own props, then the app's start view (the site's area, the provider's `view`, the catalog's
// `"regolith:viewer".view`), then the built-in fallback. MapLibre is replaced by a recorder.
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PortolanProvider } from "../context/PortolanContext";
import { Map } from "./Map";

interface FakeMap {
  options: { center?: unknown; zoom?: number; bounds?: unknown };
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
  });

  it("keeps North America when nothing says otherwise", async () => {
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
