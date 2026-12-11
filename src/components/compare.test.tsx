import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { MapScope, PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";

// A stand-in map: records moves and lets the test drive "move" events.
type Handler = () => void;
interface FakeMap {
  side: string;
  view: { center: [number, number]; zoom: number };
  handlers: Handler[];
  jumps: number;
  on: (ev: string, fn: Handler) => void;
  off: (ev: string, fn: Handler) => void;
  jumpTo: (v: { center: { lng: number; lat: number } | [number, number]; zoom: number }) => void;
  getCenter: () => { lng: number; lat: number };
  getZoom: () => number;
  getBearing: () => number;
  getPitch: () => number;
  resize: () => void;
  fire: () => void;
}
const fakes: FakeMap[] = [];
function fakeMap(side: string): FakeMap {
  const m: FakeMap = {
    side,
    view: { center: [0, 0], zoom: 2 },
    handlers: [],
    jumps: 0,
    on: (_ev, fn) => m.handlers.push(fn),
    off: (_ev, fn) => (m.handlers = m.handlers.filter((h) => h !== fn)),
    jumpTo: (v) => {
      m.jumps++;
      const c = Array.isArray(v.center) ? v.center : [v.center.lng, v.center.lat];
      m.view = { center: c as [number, number], zoom: v.zoom };
      m.fire();
    },
    getCenter: () => ({ lng: m.view.center[0], lat: m.view.center[1] }),
    getZoom: () => m.view.zoom,
    getBearing: () => 0,
    getPitch: () => 0,
    resize: () => {},
    fire: () => m.handlers.forEach((h) => h()),
  };
  return m;
}

vi.mock("./Map", async () => {
  const { useEffect: useEff } = await import("react");
  const { usePortolan: use } = await import("../context/PortolanContext");
  return {
    DEFAULT_BASEMAP: "x",
    Map: ({ label, onLoad, children }: { label: string; onLoad?: (m: unknown) => void; children?: ReactNode }) => {
      const { setMap } = use();
      useEff(() => {
        const m = fakeMap(label);
        fakes.push(m);
        setMap(m as never);
        onLoad?.(m);
      }, []);
      return (
        <div role="region" aria-label={label}>
          {children}
        </div>
      );
    },
  };
});
vi.mock("./layers", () => ({ CatalogLayers: ({ collectionIds }: { collectionIds: string[] }) => <i data-layers={collectionIds.join(",")} /> }));

const { CompareMaps } = await import("./CompareMaps");

afterEach(() => {
  cleanup();
  fakes.length = 0;
});

let ctx: PortolanContextValue;
function Probe() {
  const value = usePortolan();
  useEffect(() => {
    ctx = value;
  });
  return null;
}
const wrap = (children: ReactNode) => (
  <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
    {children}
    <Probe />
  </PortolanProvider>
);

describe("CompareMaps", () => {
  it("draws each side's layers on its own map, keeps the provider's map free, and marks both sides visible", async () => {
    render(
      wrap(
        <CompareMaps left={{ layers: ["boundaries/us-counties"], label: "Counties" }} right={{ layers: ["reference/natural-earth-countries"] }} choices={[]} />,
      ),
    );
    await waitFor(() => expect(fakes).toHaveLength(2));
    expect(screen.getByRole("region", { name: "Left map: Counties" }).querySelector("i")!.getAttribute("data-layers")).toBe("boundaries/us-counties");
    expect(
      screen
        .getByRole("region", { name: /^Right map/ })
        .querySelector("i")!
        .getAttribute("data-layers"),
    ).toBe("reference/natural-earth-countries");
    // Each map lives in its own scope: the provider's own map slot stays empty.
    expect(ctx.map).toBeNull();
    expect(ctx.visible).toEqual(["boundaries/us-counties", "reference/natural-earth-countries"]);
  });

  it("moves the other map when one moves, without echoing back", async () => {
    render(wrap(<CompareMaps left={{ layers: [] }} right={{ layers: [] }} choices={[]} />));
    await waitFor(() => expect(fakes).toHaveLength(2));
    const [a, b] = fakes as [FakeMap, FakeMap];
    a.view = { center: [-77, 39], zoom: 7 };
    const before = a.jumps;
    a.fire();
    expect(b.view).toEqual({ center: [-77, 39], zoom: 7 });
    expect(a.jumps).toBe(before);
  });

  it("moves the divider with the keyboard and hides it side by side", async () => {
    render(wrap(<CompareMaps left={{ layers: [], label: "Coarse" }} right={{ layers: [], label: "Sharpened" }} choices={[]} />));
    const divider = screen.getByRole("slider", { name: "Divider between the two maps" });
    expect(divider.getAttribute("aria-valuenow")).toBe("50");
    fireEvent.keyDown(divider, { key: "ArrowLeft" });
    expect(divider.getAttribute("aria-valuenow")).toBe("48");
    fireEvent.keyDown(divider, { key: "End" });
    expect(divider.getAttribute("aria-valuetext")).toBe("100% Coarse, 0% Sharpened");
    fireEvent.click(screen.getByRole("radio", { name: "Side by side" }));
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("offers a layer picker on each side", async () => {
    render(wrap(<CompareMaps left={{ layers: ["boundaries/us-counties"] }} right={{}} />));
    const right = (await screen.findByRole("combobox", { name: "Right map layer" })) as HTMLSelectElement;
    await waitFor(() => expect(right.options.length).toBeGreaterThan(2));
    fireEvent.change(right, { target: { value: "reference/natural-earth-countries" } });
    expect(ctx.visible).toEqual(["boundaries/us-counties", "reference/natural-earth-countries"]);
  });
});

describe("MapScope", () => {
  it("keeps a map and its drawn layers to itself while sharing the rest", async () => {
    let inner: PortolanContextValue | undefined;
    function Inner() {
      const value = usePortolan();
      useEffect(() => {
        inner = value;
      });
      return null;
    }
    render(
      wrap(
        <MapScope>
          <Inner />
        </MapScope>,
      ),
    );
    await waitFor(() => expect(inner).toBeDefined());
    inner!.setRenderedLayers("x", []);
    inner!.setTime("2026-01-01T00:00:00.000Z");
    await waitFor(() => expect(inner!.renderedLayers).toEqual({ x: [] }));
    expect(ctx.renderedLayers).toEqual({});
    await waitFor(() => expect(ctx.time).toBe("2026-01-01T00:00:00.000Z"));
  });
});
