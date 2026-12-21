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
    render(
      wrap(
        <>
          <CatalogBrowser />
          <Probe onValue={(v) => (visible = v.visible)} />
        </>,
      ),
    );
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
        if (status === "ready")
          setRenderedLayers("boundaries/us-counties", prepareStyle(style, styleUrl, "boundaries/us-counties").layers as LayerSpecification[]);
      }, [status, setRenderedLayers]);
      return null;
    }
    render(
      wrap(
        <>
          <FakeLayer />
          <Legend />
        </>,
        ["boundaries/us-counties"],
      ),
    );
    const heading = await screen.findByRole("heading", { name: "United States Counties (2023, 1:500k)" });
    const block = heading.closest("section")!;
    expect(within(block).getByText("ALAND")).toBeTruthy();
    expect(within(block).getByText("10B and over")).toBeTruthy();
  });

  it("waits for a layer that is on but not drawn yet, instead of saying no layer is on", async () => {
    let value: ReturnType<typeof usePortolan> | undefined;
    const { container } = render(
      wrap(
        <>
          <Legend />
          <Probe onValue={(v) => (value = v)} />
        </>,
        ["boundaries/us-counties"],
      ),
    );
    // While the catalog loads, and after it while the map has yet to draw the layer.
    expect(container.querySelector(".rgl-legend .rgl-loader")).not.toBeNull();
    expect(screen.queryByText("No layers on")).toBeNull();
    await waitFor(() => expect(value!.status).toBe("ready"));
    expect(container.querySelector(".rgl-legend .rgl-loader")).not.toBeNull();
    expect(screen.queryByText("No layers on")).toBeNull();
    // A layer that can't be drawn is not on its way: its place in the legend says why.
    act(() => value!.setProblem("boundaries/us-counties", "No drawable asset"));
    const block = (await screen.findByRole("heading", { name: "United States Counties (2023, 1:500k)" })).closest("section")!;
    expect(within(block).getByText("No drawable asset")).toBeTruthy();
    expect(screen.queryByText("No layers on")).toBeNull();
    expect(container.querySelector(".rgl-legend .rgl-loader")).toBeNull();
  });

  it("says no layer is on when none is, or when one names a collection the catalog doesn't have", async () => {
    render(wrap(<Legend />));
    expect(await screen.findByText("No layers on")).toBeTruthy();
    cleanup();
    let value: ReturnType<typeof usePortolan> | undefined;
    render(
      wrap(
        <>
          <Legend />
          <Probe onValue={(v) => (value = v)} />
        </>,
        ["not/in-the-catalog"],
      ),
    );
    await waitFor(() => expect(value!.status).toBe("ready"));
    expect(await screen.findByText("No layers on")).toBeTruthy();
  });
});

describe("TimeSlider", () => {
  it("steps through given times and shares the current one", async () => {
    let time: string | null = null;
    const times = ["2026-07-01T00:00:00.000Z", "2026-07-01T06:00:00.000Z", "2026-07-01T12:00:00.000Z"];
    render(
      wrap(
        <>
          <TimeSlider times={times} label="Forecast hour" timeZone="UTC" />
          <Probe onValue={(v) => (time = v.time)} />
        </>,
      ),
    );
    const slider = await screen.findByRole("slider", { name: "Forecast hour" });
    await waitFor(() => expect(time).toBe(times[0]));
    act(() => {
      // The track is laid out by time: 6 AM sits halfway along a 12-hour range.
      fireEvent.change(slider, { target: { value: "480" } });
    });
    expect(time).toBe(times[1]);
    // Short labels: the day, then the hour.
    expect(slider.getAttribute("aria-valuetext")).toBe("Wed 1, 6 AM");
    act(() => {
      fireEvent.keyDown(slider, { key: "ArrowRight" });
    });
    expect(time).toBe(times[2]);
    expect(slider.getAttribute("aria-valuetext")).toMatch(/12 PM$/);
  });

  it("reads steps from a collection's items, and shows a single date plainly", async () => {
    render(wrap(<TimeSlider collectionId="raster/sample-scenes" />));
    // The sample scenes share one date: no slider or buttons, just the date.
    expect(await screen.findByText(/1999/)).toBeTruthy();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  });

  it("plays through the steps and labels days under the slider", async () => {
    let ctx!: ReturnType<typeof usePortolan>;
    render(
      wrap(
        <>
          <TimeSlider times={["2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z", "2026-01-03T00:00:00Z"]} interval={20} />
          <Probe onValue={(v) => (ctx = v)} />
        </>,
      ),
    );
    const play = await screen.findByRole("button", { name: "Play" });
    expect(document.querySelectorAll(".rgl-time__tick")).toHaveLength(3);
    expect(document.querySelector(".rgl-time__tick")!.textContent).toBe("Thu 1");
    fireEvent.click(play);
    expect(ctx.playing).toBe(true);
    // Times given in any spelling are shared in canonical form.
    await waitFor(() => expect(ctx.time).toBe("2026-01-02T00:00:00.000Z"));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(ctx.playing).toBe(false);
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
    expect(await screen.findByText("No downloads yet")).toBeTruthy();
  });
});

describe("CatalogBrowser details flow", () => {
  it("keeps the search and returns focus to the row's menu button after Back", async () => {
    render(wrap(<CatalogBrowser searchable />));
    const search = await screen.findByRole("searchbox", { name: "Search collections" });
    fireEvent.change(search, { target: { value: "counties" } });
    const more = screen.getByRole("button", { name: "More for United States Counties (2023, 1:500k)" });
    more.focus();
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("menuitem", { name: "Details" }));
    const back = screen.getByRole("button", { name: "All collections" });
    expect(document.activeElement).toBe(back);
    fireEvent.click(back);
    expect((screen.getByRole("searchbox", { name: "Search collections" }) as HTMLInputElement).value).toBe("counties");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More for United States Counties (2023, 1:500k)" }));
  });
});
