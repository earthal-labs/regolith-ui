import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import type { SymbologyTarget } from "../catalog/symbologyTarget";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { LayerList } from "./LayerList";
import { SymbologyPanel } from "./SymbologyPanel";

afterEach(cleanup);

let ctx: PortolanContextValue;
function Probe({ targets }: { targets: Record<string, SymbologyTarget> }) {
  const value = usePortolan();
  useEffect(() => {
    ctx = value;
  });
  // Stand in for the layers, which register what they can draw once they're on the map.
  const { setSymbologyTarget } = value;
  useEffect(() => {
    for (const [id, t] of Object.entries(targets)) setSymbologyTarget(id, t);
  }, [targets, setSymbologyTarget]);
  return null;
}

const COUNTIES = "boundaries/us-counties";
const COUNTRIES = "reference/natural-earth-countries";

const pop = [10, 12, 15, 20, 22, 25, 80, 85, 90, null, "", "n/a"];
const vector: SymbologyTarget = {
  kind: "vector",
  geometry: ["polygon"],
  fields: [
    { name: "POP", title: "Population", type: "number" },
    { name: "STATE", type: "string" },
  ],
  values: async (field) => ({ values: field === "POP" ? pop : ["WA", "OR", "WA", null, "ID"], scope: "view" }),
};
const raster: SymbologyTarget = {
  kind: "raster",
  ramp: { colormap: "viridis", min: 0, max: 100, unit: "°F" },
  values: async () => Array.from({ length: 101 }, (_, i) => i),
};

const wrap = (children: ReactNode, targets: Record<string, SymbologyTarget>, visible = [COUNTRIES, COUNTIES]) => (
  <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} initialVisible={visible}>
    {children}
    <Probe targets={targets} />
  </PortolanProvider>
);

describe("SymbologyPanel", () => {
  it("opens from the layer menu, colours by a field and goes back", async () => {
    render(wrap(<LayerList />, { [COUNTIES]: vector }));
    await waitFor(() => expect(screen.getAllByRole("listitem")[0]!.textContent).toMatch(/United States Counties/));
    fireEvent.click(screen.getByRole("button", { name: /Options for United States Counties/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Symbology" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Layers" }));
    const by = screen.getByRole("combobox", { name: "Colour by" });
    expect(
      within(by)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["The layer’s own style", "One colour", "Population", "STATE"]);

    // A number field starts as a continuous ramp over its real values (nulls, blanks and text left out).
    fireEvent.change(by, { target: { value: "POP" } });
    await waitFor(() => expect(ctx.symbology[COUNTIES]).toMatchObject({ type: "continuous", field: "POP", min: 10, max: 90 }));
    expect(screen.getByText(/From the features loaded in this view/)).toBeTruthy();

    // Classes: natural breaks by default, then edit a break by hand.
    fireEvent.click(screen.getByRole("radio", { name: "Classes" }));
    expect(ctx.symbology[COUNTIES]).toMatchObject({ type: "classified", method: "jenks" });
    fireEvent.change(screen.getByRole("combobox", { name: "Classes" }), { target: { value: "3" } });
    expect(ctx.symbology[COUNTIES]!.breaks).toHaveLength(2);
    const upper = screen.getByRole("textbox", { name: "Upper bound of class 1" });
    fireEvent.change(upper, { target: { value: "50" } });
    fireEvent.keyDown(upper, { key: "Enter" });
    expect(ctx.symbology[COUNTIES]).toMatchObject({ method: "manual" });
    expect(ctx.symbology[COUNTIES]!.breaks![0]).toBe(50);
    // A break that isn't larger than the one before is refused, with a reason.
    const second = screen.getByRole("textbox", { name: "Upper bound of class 2" });
    fireEvent.change(second, { target: { value: "5" } });
    fireEvent.blur(second);
    expect(screen.getByRole("alert").textContent).toMatch(/larger than the one before/);
    expect(ctx.symbology[COUNTIES]!.breaks![1]).not.toBe(5);

    // A text field draws each value.
    fireEvent.change(by, { target: { value: "STATE" } });
    await waitFor(() => expect(ctx.symbology[COUNTIES]).toMatchObject({ type: "unique", field: "STATE" }));
    expect(ctx.symbology[COUNTIES]!.categories!.map((c) => c.value)).toEqual(["WA", "ID", "OR"]);

    // Reset goes back to the catalog's style.
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(ctx.symbology[COUNTIES]).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Layers" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Options for United States Counties/ }));
  });

  it("stretches and classifies a raster", async () => {
    render(wrap(<SymbologyPanel collectionId={COUNTRIES} />, { [COUNTRIES]: raster }));
    await waitFor(() => screen.getByRole("combobox", { name: "Stretch" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Stretch" }), { target: { value: "percent" } });
    expect(ctx.symbology[COUNTRIES]).toMatchObject({ type: "stretch", stretch: "percent", min: 2, max: 98 });
    fireEvent.click(screen.getByRole("radio", { name: "Inferno" }));
    expect(ctx.symbology[COUNTRIES]!.colormap).toBe("inferno");
    fireEvent.click(screen.getByRole("switch", { name: "Reverse" }));
    expect(ctx.symbology[COUNTRIES]!.reverse).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Classes" }));
    expect(ctx.symbology[COUNTRIES]).toMatchObject({ type: "classified", breaks: [20, 40, 60, 80] });
  });

  it("says why when the layer is off or has nothing to restyle", async () => {
    render(wrap(<SymbologyPanel collectionId={COUNTRIES} />, {}, [COUNTRIES]));
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/own colours/));
    act(() => ctx.setVisible(COUNTRIES, false));
    expect(screen.getByText(/Turn this layer on/)).toBeTruthy();
  });

  it("ignores a saved style whose field the data no longer has", async () => {
    render(wrap(<SymbologyPanel collectionId={COUNTIES} />, { [COUNTIES]: vector }));
    await waitFor(() => screen.getByRole("combobox", { name: "Colour by" }));
    act(() => ctx.setSymbology(COUNTIES, { type: "continuous", field: "GONE", min: 0, max: 1 }));
    // The panel doesn't crash or pretend: no field is chosen and the layer's own style options stay available.
    expect((screen.getByRole("combobox", { name: "Colour by" }) as HTMLSelectElement).value).toBe("");
    expect(screen.getByText(/no longer has/).textContent).toMatch(/GONE/);
  });
});
