import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { PortolanProvider, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { Chart } from "./Chart";
import { FeatureSearch } from "./FeatureSearch";
import { SummaryStats } from "./SummaryStats";

const PARKS = [
  { SITE_NAME: "Franklin Park", DISTRICT: "Dorchester", ACRES: 500 },
  { SITE_NAME: "Boston Common", DISTRICT: "Central", ACRES: 50 },
  { SITE_NAME: "Public Garden", DISTRICT: "Central", ACRES: 24 },
  { SITE_NAME: "Jamaica Pond", DISTRICT: "Jamaica Plain", ACRES: 68 },
];

vi.mock("../catalog/geoparquet", () => ({
  readGeoParquetCached: () =>
    Promise.resolve({
      type: "FeatureCollection",
      features: PARKS.map((p, i) => ({ type: "Feature", properties: p, geometry: { type: "Point", coordinates: [-71 - i / 100, 42.3] } })),
    }),
}));

afterEach(cleanup);

let ctx: PortolanContextValue;
function Probe() {
  const value = usePortolan();
  useEffect(() => {
    ctx = value;
  });
  return null;
}
const ID = "boundaries/boston-open-space";
const wrap = (children: ReactNode) => (
  <PortolanProvider catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch}>
    {children}
    <Probe />
  </PortolanProvider>
);

describe("SummaryStats", () => {
  it("shows count and total, and follows the shared filter", async () => {
    render(wrap(<SummaryStats collectionId={ID} column="ACRES" stats={["count", "sum"]} />));
    await waitFor(() => expect(screen.getByText("Features").nextElementSibling!.textContent).toBe("4"));
    expect(screen.getByText("Total ACRES").nextElementSibling!.textContent).toBe("642");
    ctx.setFilter(ID, ["==", ["get", "DISTRICT"], "Central"]);
    await waitFor(() => expect(screen.getByText("Features").nextElementSibling!.textContent).toBe("2"));
    expect(screen.getByText("of 4")).toBeTruthy();
    expect(screen.getByText("Total ACRES").nextElementSibling!.textContent).toBe("74");
  });
});

describe("Chart", () => {
  it("adds up a value per category, largest first, as a table", async () => {
    render(wrap(<Chart collectionId={ID} column="DISTRICT" valueColumn="ACRES" aggregate="sum" />));
    const rows = await screen.findAllByRole("row");
    const body = rows.slice(1).map((r) => r.textContent);
    expect(body).toEqual(["Dorchester500", "Central74", "Jamaica Plain68"]);
    expect(screen.getByRole("figure").getAttribute("aria-labelledby")).toBeTruthy();
  });

  it("bins a number column into a histogram", async () => {
    render(wrap(<Chart collectionId={ID} column="ACRES" bins={2} />));
    const rows = await screen.findAllByRole("row");
    expect(rows.slice(1).map((r) => r.textContent)).toEqual(["24 to 2623", "262 to 5001"]);
  });
});

describe("FeatureSearch", () => {
  it("suggests matches, moves with the arrow keys and picks with Enter", async () => {
    const onSelect = vi.fn();
    render(wrap(<FeatureSearch collectionId={ID} detailColumn="DISTRICT" onSelect={onSelect} />));
    const box = screen.getByRole("combobox", { name: "Find a feature" });
    await waitFor(() => expect((box as HTMLInputElement).placeholder).toBe("Search 4 features"));
    fireEvent.change(box, { target: { value: "ar" } });
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Franklin ParkDorchester", "Public GardenCentral"]);
    expect(box.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(box.getAttribute("aria-activedescendant")).toBe(options[1]!.id);
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ props: PARKS[2] }));
    expect((box as HTMLInputElement).value).toBe("Public Garden");
    expect(box.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("ItemDetails and DataUrls", () => {
  it("shows the item header, facts, tabs and copyable GIS URLs", async () => {
    const { ItemDetails } = await import("./ItemDetails");
    const open = vi.fn();
    render(wrap(<ItemDetails collectionId={ID} headingLevel={1} onOpenInMap={open} />));
    expect(await screen.findByRole("heading", { level: 1, name: "Boston Open Space" })).toBeTruthy();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Overview", "Fields", "Data", "Files", "Terms"]);
    // Details has the same rows on every item page, "Not given" where the catalog doesn't say.
    const details = screen.getByRole("heading", { name: "Details" }).parentElement!;
    expect([...details.querySelectorAll("dt")].map((d) => d.textContent)).toEqual([
      "Type",
      "Owner",
      "Published",
      "Updated",
      "Covers",
      "Format",
      "Size",
      "Licence",
    ]);
    expect(screen.getByRole("heading", { name: "Description" })).toBeTruthy();
    expect(screen.getByText("STAC collection").getAttribute("title")).toBe(`${BASE}boundaries/boston-open-space/collection.json`);
    expect(screen.getByRole("button", { name: "Copy URL for GeoParquet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy URL for PMTiles" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^View$/ }));
    expect(open).toHaveBeenCalled();
  });
});

describe("CollectionGallery", () => {
  it("lists every collection as a card and searches them", async () => {
    const { CollectionGallery } = await import("../components/CollectionGallery");
    const onOpen = vi.fn();
    render(wrap(<CollectionGallery onOpen={onOpen} />));
    await waitFor(() => expect(screen.getAllByRole("listitem").length).toBe(9));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search datasets" }), { target: { value: "boston" } });
    expect(screen.getAllByRole("listitem").length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Boston Open Space" }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: ID }));
  });
});

describe("item sections", () => {
  it("shows the summary as a lead, terms and acknowledgements only when given, and Not given for missing details", async () => {
    const { ItemOverview, ItemFacts, firstSentence } = await import("./itemSections");
    expect(firstSentence("One. Two.")).toBe("One.");
    const { container, rerender } = render(<ItemOverview headingLevel={2} summary="Short." description="Long text." />);
    expect(container.querySelector(".rgl-itemsec__lead")!.textContent).toBe("Short.");
    expect(screen.queryByRole("heading", { name: "Terms of use" })).toBeNull();
    rerender(<ItemOverview headingLevel={2} summary="Long text." description="Long text. More." />);
    expect(container.querySelector(".rgl-itemsec__lead")).toBeNull();
    rerender(<ItemOverview headingLevel={2} description="Long text." licence="CC-BY-4.0" terms="Cite us." providers={[{ name: "NOAA" }]} />);
    expect(screen.getByRole("heading", { name: "Terms of use" })).toBeTruthy();
    expect(screen.getByText("Cite us.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Acknowledgements" })).toBeTruthy();
    cleanup();
    const { ItemTerms } = await import("./itemSections");
    render(<ItemTerms headingLevel={2} />);
    expect(screen.getByText(/No licence given/)).toBeTruthy();
    cleanup();
    render(<ItemTerms headingLevel={2} licence="CC-BY-4.0" terms="Cite **us**." />);
    expect(screen.getByText("CC-BY-4.0")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Terms of use" })).toBeTruthy();
    cleanup();
    render(<ItemFacts headingLevel={2} rows={[["Owner", undefined]]} />);
    expect(screen.getByText("Not given")).toBeTruthy();
  });
});

describe("formatCoverage", () => {
  it("shows a week to the day, years by month, and one date once", async () => {
    const { formatCoverage } = await import("./ItemDetails");
    const week = formatCoverage("2026-12-08T00:00:00Z", "2026-12-15T00:00:00Z")!;
    expect(week).toMatch(/8/);
    expect(week).toMatch(/15/);
    expect(week).not.toMatch(/7/); // read in UTC: midnight doesn't slip back to the 7th
    const years = formatCoverage("2020-01-01T00:00:00Z", "2025-12-31T00:00:00Z")!;
    expect(years).toMatch(/2020/);
    expect(years).not.toMatch(/31/);
    expect(formatCoverage("2026-12-08T00:00:00Z", "2026-12-08T00:00:00Z")).not.toMatch(/–|-\s/);
    expect(formatCoverage(null, "2026-12-08T00:00:00Z")).toMatch(/^Open to /);
    expect(formatCoverage(null, null)).toBeUndefined();
  });
});
