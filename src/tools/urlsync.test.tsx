import { act, cleanup, render, waitFor } from "@testing-library/react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { UrlStateSync } from "./ShareLink";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const map = { getCenter: () => ({ lat: 39, lng: -98 }), getZoom: () => 3, jumpTo: () => {}, on: () => {}, off: () => {} };

function Ctx({ onValue, withMap = true }: { onValue: (v: PortolanContextValue) => void; withMap?: boolean }) {
  const ctx = usePortolan();
  useEffect(() => {
    if (withMap) ctx.setMap(map as unknown as MapLibreMap);
  }, [ctx.setMap, withMap]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    onValue(ctx);
  });
  return null;
}

describe("UrlStateSync", () => {
  it("writes the URL at most about once a second while an animation changes the time, and never throws", async () => {
    let ctx: PortolanContextValue | null = null;
    let calls = 0;
    // Safari's behaviour: throw once the page has called replaceState too often.
    vi.spyOn(history, "replaceState").mockImplementation(() => {
      calls++;
      if (calls > 3) throw new DOMException("Attempt to use history.replaceState() more than 100 times per 10 seconds", "SecurityError");
    });
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]}>
        <Ctx onValue={(v) => (ctx = v)} />
        <UrlStateSync />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx?.status).toBe("ready"));
    vi.useFakeTimers();
    for (let i = 0; i < 50; i++) {
      act(() => ctx!.setTime(new Date(Date.UTC(2026, 11, 8, i)).toISOString()));
      act(() => vi.advanceTimersByTime(100));
    }
    act(() => vi.advanceTimersByTime(2000));
    vi.useRealTimers();
    // 50 time changes over 5 seconds: about 6 writes, not 50; the throwing ones were swallowed.
    expect(calls).toBeGreaterThan(2);
    expect(calls).toBeLessThanOrEqual(7);
  });

  it("restores layers from the link before the map is ready, so a layer switched off meanwhile stays off", async () => {
    let ctx: PortolanContextValue | null = null;
    location.hash = "#layers=reference/natural-earth-populated-places";
    const { rerender } = render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]}>
        <Ctx onValue={(v) => (ctx = v)} withMap={false} />
        <UrlStateSync />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx?.visible).toEqual(["reference/natural-earth-populated-places"]));
    // The user switches it off while the basemap is still loading; then the map arrives.
    act(() => ctx!.setVisible("reference/natural-earth-populated-places", false));
    rerender(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={[]}>
        <Ctx onValue={(v) => (ctx = v)} withMap />
        <UrlStateSync />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx?.map).toBeTruthy());
    expect(ctx!.visible).toEqual([]);
    location.hash = "";
  });
});
