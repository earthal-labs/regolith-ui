import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import type { FetchLike } from "../catalog/load";
import { CatalogUpdateNotice } from "../components/CatalogUpdateNotice";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "./PortolanContext";

afterEach(cleanup);

/** Serves the fixtures, with the root catalog's title replaced once `version` changes. */
function changingFetch() {
  const state = { version: 0, inits: [] as (RequestInit | undefined)[] };
  const doFetch: FetchLike = async (input, init) => {
    state.inits.push(init);
    const res = await fixtureFetch(input, init);
    if (String(input) !== `${BASE}catalog.json` || state.version === 0) return res;
    const json = await res.json();
    return new Response(JSON.stringify({ ...json, title: `Run ${state.version}` }), { status: 200 });
  };
  return { state, doFetch };
}

function Probe({ onValue }: { onValue: (v: PortolanContextValue) => void }) {
  const value = usePortolan();
  useEffect(() => {
    onValue(value);
  });
  return null;
}

describe("catalog refresh", () => {
  it("swaps in newer contents without touching visible layers, and reports unchanged refreshes", async () => {
    const { state, doFetch } = changingFetch();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={doFetch} initialVisible={["a"]}>
        <CatalogUpdateNotice />
        <Probe onValue={(v) => (ctx = v)} />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.status).toBe("ready"));
    const firstTitle = ctx.catalog?.title;
    // The first load revalidates too: a browser-cached catalog must never hide an edit after a reload.
    expect(state.inits.length).toBeGreaterThan(0);
    expect(state.inits.every((init) => init?.cache === "no-cache")).toBe(true);

    let changed = await act(() => ctx.refreshCatalog());
    expect(changed).toBe(false);
    expect(ctx.revision).toBe(0);
    expect(state.inits.at(-1)?.cache).toBe("no-cache");

    state.version = 1;
    changed = await act(() => ctx.refreshCatalog());
    expect(changed).toBe(true);
    expect(ctx.catalog?.title).toBe("Run 1");
    expect(ctx.catalog?.title).not.toBe(firstTitle);
    expect(ctx.revision).toBe(1);
    expect(ctx.visible).toEqual(["a"]);
    expect(screen.getByText("Newer data loaded")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Newer data loaded")).toBeNull();
  });

  it("re-reads on an interval", async () => {
    const { state, doFetch } = changingFetch();
    let ctx!: PortolanContextValue;
    render(
      <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={doFetch} refresh={{ interval: 30, onFocus: false }}>
        <Probe onValue={(v) => (ctx = v)} />
      </PortolanProvider>,
    );
    await waitFor(() => expect(ctx.status).toBe("ready"));
    state.version = 2;
    await waitFor(() => expect(ctx.catalog?.title).toBe("Run 2"));
    expect(ctx.revision).toBe(1);
  });
});
