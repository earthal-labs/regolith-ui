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

function Ctx({ onValue }: { onValue: (v: PortolanContextValue) => void }) {
  const ctx = usePortolan();
  useEffect(() => ctx.setMap(map as unknown as MapLibreMap), [ctx.setMap]); // eslint-disable-line react-hooks/exhaustive-deps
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
});
