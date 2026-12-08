import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { LayerSpecification } from "maplibre-gl";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { prepareStyle } from "../catalog/style";
import { PortolanProvider, usePortolan } from "../context/PortolanContext";
import { CatalogBrowser } from "./CatalogBrowser";
import { DownloadPanel } from "./DownloadPanel";
import { Legend } from "./Legend";
import { TimeSlider } from "./TimeSlider";

afterEach(cleanup);

const wrap = (children: ReactNode, initialVisible: string[] = []) => (
  <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={initialVisible}>
    {children}
  </PortolanProvider>
);

function Probe({ onValue }: { onValue: (v: ReturnType<typeof usePortolan>) => void }) {
  const value = usePortolan();
  useEffect(() => {
    onValue(value);
  });
  return null;
}

describe("CatalogBrowser", () => {
  it("lists collections in collapsible groups and switches them on", async () => {
    let visible: string[] = [];
    render(wrap(<><CatalogBrowser /><Probe onValue={(v) => (visible = v.visible)} /></>));
    expect(screen.getByRole("status").textContent).toMatch(/Loading catalog/);
    expect(await screen.findByRole("heading", { level: 2, name: "Portolan Reference Catalog" })).toBeTruthy();
    const group = screen.getByRole("button", { name: /Administrative Boundaries/ });
    expect(group.getAttribute("aria-expanded")).toBe("true");

    const toggle = screen.getByRole("switch", { name: "Show United States Counties (2023, 1:500k) on the map" });
    fireEvent.click(toggle);
    expect(visible).toEqual(["boundaries/us-counties"]);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    // Once on, its style can be changed in place.
    expect(screen.getByRole("combobox", { name: /Style for United States Counties/ })).toBeTruthy();

    // A table can't be drawn: its switch is disabled and the row says so.
    const table = screen.getByRole("switch", { name: /Eurostat/ }) as HTMLButtonElement;
    expect(table.disabled).toBe(true);
    expect(screen.queryByText("Table · download only")).toBeNull();
    expect(document.getElementById(table.getAttribute("aria-describedby")!)!.textContent).toMatch(/Download only/);

    fireEvent.click(group);
    expect(group.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens a collection's details and comes back", async () => {
    render(wrap(<CatalogBrowser />));
    fireEvent.click(await screen.findByRole("button", { name: "More for United States Counties (2023, 1:500k)" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Details" }));
    expect(screen.getByText("CC0-1.0")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "All collections" }));
    expect(screen.getByRole("switch", { name: /United States Counties/ })).toBeTruthy();
  });

  it("filters by search text", async () => {
    render(wrap(<CatalogBrowser searchable />));
    const box = await screen.findByLabelText("Search collections");
    fireEvent.change(box, { target: { value: "counties" } });
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    fireEvent.change(box, { target: { value: "zzzz" } });
    expect(screen.getByText(/No collections match/)).toBeTruthy();
  });

  it("shows an error when the catalog can't load", async () => {
    render(
      <PortolanProvider catalogUrl={`${BASE}missing.json`} fetch={fixtureFetch}>
        <CatalogBrowser />
      </PortolanProvider>,
    );
    expect((await screen.findByRole("alert")).textContent).toMatch(/HTTP 404/);
  });
});

describe("Legend", () => {
  it("builds a legend from the layers a collection drew", async () => {
    const styleUrl = `${BASE}boundaries/us-counties/styles/land-area.json`;
    const style = JSON.parse(readFileSync(resolve("test/fixtures/portolan-reference/boundaries/us-counties/styles/land-area.json"), "utf8"));
    function FakeLayer() {
      const { setRenderedLayers, status } = usePortolan();
      useEffect(() => {
        if (status === "ready") setRenderedLayers("boundaries/us-counties", prepareStyle(style, styleUrl, "boundaries/us-counties").layers as LayerSpecification[]);
      }, [status, setRenderedLayers]);
      return null;
    }
    render(wrap(<><FakeLayer /><Legend /></>, ["boundaries/us-counties"]));
    const heading = await screen.findByRole("heading", { name: "United States Counties (2023, 1:500k)" });
    const block = heading.closest("section")!;
    expect(within(block).getByText("ALAND")).toBeTruthy();
    expect(within(block).getByText("10B and over")).toBeTruthy();
  });
});

describe("TimeSlider", () => {
  it("steps through given times and shares the current one", async () => {
    let time: string | null = null;
    const times = ["2026-07-01T00:00:00Z", "2026-07-01T06:00:00Z", "2026-07-01T12:00:00Z"];
    render(wrap(<><TimeSlider times={times} label="Forecast hour" /><Probe onValue={(v) => (time = v.time)} /></>));
    const slider = await screen.findByRole("slider", { name: "Forecast hour" });
    await waitFor(() => expect(time).toBe(times[0]));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(time).toBe(times[1]);
    expect(slider.getAttribute("aria-valuetext")).toMatch(/06:00/);
    expect(screen.getByText("2 of 3")).toBeTruthy();
    act(() => {
      fireEvent.change(slider, { target: { value: "2" } });
    });
    expect(time).toBe(times[2]);
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("reads steps from a collection's items", async () => {
    render(wrap(<TimeSlider collectionId="raster/sample-scenes" />));
    expect(await screen.findByText("1 of 1")).toBeTruthy();
  });
});

describe("DownloadPanel", () => {
  it("lists a visible collection's files with format and size, and its items", async () => {
    render(wrap(<DownloadPanel />, ["raster/sample-scenes"]));
    const heading = await screen.findByRole("heading", { name: /Sample raster scenes/i });
    const block = heading.closest("section")!;
    const overview = within(block).getByRole("link", { name: /overview \(COG\)/i });
    expect(overview.getAttribute("href")).toBe(`${BASE}raster/sample-scenes/overview.tif`);
    expect(within(block).getByText("COG · 63 KB")).toBeTruthy();
    expect(await within(block).findByText(/^16 items/)).toBeTruthy();
  });

  it("prompts when nothing is visible", async () => {
    render(wrap(<DownloadPanel />));
    expect(await screen.findByText(/Turn on a layer/)).toBeTruthy();
  });
});
