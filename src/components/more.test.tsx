import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Database, Layers } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { ActionPanels } from "../layout/ActionBar";
import { Notice } from "../layout/feedback";
import { Tabs } from "../layout/Tabs";
import { BasemapGallery, DEFAULT_BASEMAPS } from "../tools/BasemapGallery";
import { LayerList } from "../tools/LayerList";

afterEach(cleanup);

let ctx: PortolanContextValue;
function Probe() {
  const value = usePortolan();
  useEffect(() => {
    ctx = value;
  });
  return null;
}
const wrap = (children: ReactNode, visible: string[] = []) => (
  <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={visible}>
    {children}
    <Probe />
  </PortolanProvider>
);

describe("LayerList", () => {
  it("lists the top layer first, reorders, sets opacity and removes", async () => {
    render(wrap(<LayerList />, ["reference/natural-earth-countries", "boundaries/us-counties"]));
    await waitFor(() => expect(screen.getAllByRole("listitem")[0]!.textContent).toMatch(/United States Counties/));
    // The drag handle moves a layer with the arrow keys too.
    fireEvent.keyDown(screen.getByRole("button", { name: /Reorder United States Counties/ }), { key: "ArrowDown" });
    expect(ctx.visible).toEqual(["boundaries/us-counties", "reference/natural-earth-countries"]);
    // The options button opens a menu; Opacity in it shows the slider.
    expect(screen.queryByRole("slider", { name: "Opacity" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Options for United States Counties/ }));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Zoom to", "Rename", "Symbology", "Opacity", "Remove from map"]);
    expect(screen.queryByRole("slider", { name: "Opacity" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Opacity" }));
    fireEvent.change(screen.getAllByRole("slider", { name: "Opacity" })[0]!, { target: { value: "40" } });
    expect(Object.values(ctx.opacity)).toEqual([0.4]);
    // Rename: the new name shows in the list; Escape would cancel, an empty name restores the original.
    fireEvent.click(screen.getByRole("button", { name: /Options for United States Counties/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    const field = screen.getByRole("textbox", { name: "Layer name" });
    fireEvent.change(field, { target: { value: "Counties" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(ctx.titleOf("boundaries/us-counties")).toBe("Counties");
    expect(screen.getAllByRole("listitem")[1]!.textContent).toMatch(/^Counties/);
    fireEvent.click(screen.getByRole("button", { name: /Options for Counties/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove from map" }));
    expect(ctx.visible).toEqual(["reference/natural-earth-countries"]);
  });

  it("is for looking only without rename, reorder and symbology: a switch, Zoom to and Opacity", async () => {
    const both = ["reference/natural-earth-countries", "boundaries/us-counties"];
    render(wrap(<LayerList choices={both} rename={false} reorder={false} symbology={false} />, both));
    await waitFor(() => expect(screen.getAllByRole("switch").length).toBe(2));
    expect(screen.queryByRole("button", { name: /Reorder/ })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /Options for United States Counties/ }));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Zoom to", "Opacity"]);
  });

  it("reorders by dragging the handle", async () => {
    render(wrap(<LayerList />, ["reference/natural-earth-countries", "boundaries/us-counties"]));
    await waitFor(() => expect(screen.getAllByRole("listitem")[0]!.textContent).toMatch(/United States Counties/));
    const rows = screen.getAllByRole("listitem");
    rows.forEach((row, i) => {
      row.getBoundingClientRect = () => ({
        top: i * 40,
        height: 40,
        bottom: i * 40 + 40,
        left: 0,
        right: 300,
        width: 300,
        x: 0,
        y: i * 40,
        toJSON: () => ({}),
      });
    });
    const handle = screen.getByRole("button", { name: /Reorder United States Counties/ });
    fireEvent.pointerDown(handle, { clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 70, pointerId: 1 });
    // The row stops at the end of the list and the row it passed slides up to make room.
    expect(rows[0]!.style.transform).toBe("translateY(40px)");
    expect(rows[1]!.style.transform).toBe("translateY(-40px)");
    fireEvent.pointerUp(handle, { clientY: 70, pointerId: 1 });
    expect(ctx.visible).toEqual(["boundaries/us-counties", "reference/natural-earth-countries"]);
  });
  it("takes a tall row past a short one to the very top", async () => {
    render(wrap(<LayerList />, ["reference/natural-earth-countries", "boundaries/us-counties"]));
    await waitFor(() => expect(screen.getAllByRole("listitem")[0]!.textContent).toMatch(/United States Counties/));
    // A one-line row on top, a two-line row under it.
    const sizes = [
      { top: 0, height: 40 },
      { top: 40, height: 64 },
    ];
    screen.getAllByRole("listitem").forEach((row, i) => {
      const { top, height } = sizes[i]!;
      row.getBoundingClientRect = () => ({ top, height, bottom: top + height, left: 0, right: 300, width: 300, x: 0, y: top, toJSON: () => ({}) });
    });
    const handle = screen.getByRole("button", { name: /Reorder Natural Earth Countries/ });
    fireEvent.pointerDown(handle, { clientY: 72, pointerId: 1 });
    // Dragged as far up as the list allows: its top meets the list's top.
    fireEvent.pointerMove(handle, { clientY: 0, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 0, pointerId: 1 });
    expect(ctx.visible).toEqual(["boundaries/us-counties", "reference/natural-earth-countries"]);
  });
});

describe("FeatureFilter", () => {
  it("builds a filter from the catalog's columns and shares it", async () => {
    render(wrap(<FeatureFilter collectionId="boundaries/us-counties" />, ["boundaries/us-counties"]));
    const column = await screen.findByLabelText("Column");
    expect((column as HTMLSelectElement).value).toBe("NAME");
    fireEvent.change(column, { target: { value: "ALAND" } });
    fireEvent.change(screen.getByLabelText("Condition"), { target: { value: ">" } });
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "1000000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Add condition" }));
    expect(ctx.filters["boundaries/us-counties"]).toEqual(["all", [">", ["to-number", ["get", "ALAND"]], 1e9]]);
    fireEvent.click(screen.getByRole("button", { name: /Remove ALAND greater than/ }));
    expect(ctx.filters["boundaries/us-counties"]).toBeUndefined();
  });
});

describe("CollectionInfo", () => {
  it("shows licence, providers, columns and links", async () => {
    render(wrap(<CollectionInfo collectionId="boundaries/us-counties" />));
    expect(await screen.findByRole("heading", { name: "United States Counties (2023, 1:500k)" })).toBeTruthy();
    expect(screen.getByText("CC0-1.0")).toBeTruthy();
    expect(screen.getByRole("link", { name: "U.S. Census Bureau" })).toBeTruthy();
    expect(screen.getByText("Columns (15)")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Documentation \(README\)/ }).getAttribute("href")).toBe(`${BASE}boundaries/us-counties/README.md`);
  });
});

describe("BasemapGallery", () => {
  it("sets the basemap in the provider", async () => {
    render(wrap(<BasemapGallery />));
    fireEvent.click(await screen.findByRole("radio", { name: "Streets" }));
    await waitFor(() => expect(ctx.basemap).toBe(DEFAULT_BASEMAPS[1]!.style));
    expect(ctx.basemapId).toBe("liberty");
    fireEvent.click(screen.getByRole("radio", { name: "None" }));
    await waitFor(() => expect(ctx.basemap).toBeNull());
  });
});

describe("layout", () => {
  it("Tabs move with arrow keys", () => {
    render(
      <Tabs
        label="Data"
        tabs={[
          { id: "a", label: "A", content: "first" },
          { id: "b", label: "B", content: "second" },
        ]}
      />,
    );
    const [a] = screen.getAllByRole("tab");
    fireEvent.keyDown(a!, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "B" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("second");
  });

  it("Tabs move on with the left arrow where the page reads right to left", () => {
    render(
      <div dir="rtl">
        <Tabs
          label="Data"
          tabs={[
            { id: "a", label: "A", content: "first" },
            { id: "b", label: "B", content: "second" },
            { id: "c", label: "C", content: "third" },
          ]}
        />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole("tab", { name: "A" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "B" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "B" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "A" }).getAttribute("aria-selected")).toBe("true");
  });

  it("ActionPanels opens one panel at a time and closes", () => {
    render(
      <ActionPanels
        items={[
          { id: "layers", label: "Layers", icon: Layers, content: "layers body" },
          { id: "data", label: "Data", icon: Database, content: "data body" },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Layers" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Data" }));
    expect(screen.getByText("data body")).toBeTruthy();
    expect(screen.queryByText("layers body")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(screen.queryByText("data body")).toBeNull();
  });

  it("ActionPanels draws an action with an address as a link, in the bar and behind More", () => {
    const items = [
      { id: "layers", label: "Layers", icon: Layers, content: "layers body" },
      { id: "data", label: "Data", icon: Database, content: "data body" },
      { id: "open", label: "Open in Map", icon: Layers, href: "./map.html?webmap=m1&edit=1" },
      { id: "bad", label: "Bad", icon: Layers, href: "javascript:alert(1)" },
    ];
    render(<ActionPanels items={items} primary={1} />);
    const link = screen.getByRole("link", { name: "Open in Map" });
    expect(link.getAttribute("href")).toBe("./map.html?webmap=m1&edit=1");
    // A link is not a toggle, and an address that can't be a link is switched off instead of followed.
    expect(link.hasAttribute("aria-pressed")).toBe(false);
    expect(screen.queryByRole("link", { name: "Bad" })).toBeNull();
    expect((screen.getByRole("button", { name: "Bad" }) as HTMLButtonElement).disabled).toBe(true);
    // Behind More (a phone's sheet), it is a link too.
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getAllByRole("link", { name: "Open in Map" }).length).toBe(2);
  });

  it("Notice uses alert for errors and status otherwise", () => {
    render(
      <>
        <Notice kind="error">bad</Notice>
        <Notice>fine</Notice>
      </>,
    );
    expect(screen.getByRole("alert").textContent).toMatch(/bad/);
    expect(screen.getByRole("status").textContent).toMatch(/fine/);
  });
});
