import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../../stories/sampleCatalog";
import { PortolanProvider } from "../context/PortolanContext";
import { DataCatalog } from "./DataCatalog";
import { DatasetCard } from "./DatasetCard";

afterEach(cleanup);

function setup(onOpen = vi.fn()) {
  render(
    <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
      <DataCatalog hero onOpen={onOpen} />
    </PortolanProvider>,
  );
  return onOpen;
}

const cards = () => screen.getAllByRole("article");

describe("DataCatalog", () => {
  it("lists every dataset with filters and counts, and narrows by search, filter and topic", async () => {
    const onOpen = setup();
    await waitFor(() => expect(screen.getByRole("status", { name: "" }).textContent).toMatch(/^12 datasets/), { timeout: 5000 });
    expect(cards()).toHaveLength(12);
    expect(screen.getByRole("heading", { level: 1, name: "Sample data catalog" })).toBeTruthy();

    const providers = screen.getByRole("group", { name: "Provider" });
    fireEvent.click(within(providers).getByRole("checkbox", { name: /NOAA/ }));
    expect(cards()).toHaveLength(4);
    expect(screen.getByText(/of 12/)).toBeTruthy();
    // Other facets count within the choice; this one still offers the alternatives.
    expect(
      within(screen.getByRole("group", { name: "Type" }))
        .getByRole("checkbox", { name: /Raster/ })
        .closest("label")!.textContent,
    ).toMatch(/1/);
    expect(within(providers).getByRole("checkbox", { name: /USGS/ })).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search datasets" }), { target: { value: "wind" } });
    expect(cards()).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Remove filter NOAA" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search datasets" }), { target: { value: "" } });
    expect(cards()).toHaveLength(12);

    fireEvent.click(screen.getByRole("button", { name: "heat" }));
    expect(cards()).toHaveLength(2);
    expect(screen.getByRole("button", { name: "heat" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(cards()[0]!).getByRole("button", { name: /heat index|Land surface/i }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: expect.stringMatching(/heat-index|land-surface/) }));
  });

  it("shows an empty state with a way out when nothing matches", async () => {
    setup();
    await waitFor(() => expect(cards()).toHaveLength(12), { timeout: 5000 });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search datasets" }), { target: { value: "volcano" } });
    expect(screen.getByRole("heading", { name: "No datasets match" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(cards()).toHaveLength(12);
  });

  it("sorts by most recently updated", async () => {
    setup();
    await waitFor(() => expect(cards()).toHaveLength(12), { timeout: 5000 });
    fireEvent.change(screen.getByRole("combobox", { name: "Sort by" }), { target: { value: "updated" } });
    const last = cards().at(-1)!;
    expect(within(last).getByRole("heading").textContent).toBe("Watersheds (HUC-8)");
  });
});

describe("DatasetCard", () => {
  it("is one link, refuses unsafe URLs, caps tags, and puts the publisher in the footer", () => {
    render(
      <>
        <DatasetCard
          title="Counties"
          href="https://example.com/c"
          tags={["a", "b", "c", "d", "e"]}
          meta={["Updated today", undefined]}
          publisher={{ name: "Ana Ruiz" }}
        />
        <DatasetCard title="Bad" href="javascript:alert(1)" />
      </>,
    );
    expect(screen.getByRole("link", { name: "Counties" }).getAttribute("href")).toBe("https://example.com/c");
    expect(screen.queryByRole("link", { name: "Bad" })).toBeNull();
    const tags = within(screen.getByRole("list", { name: "Tags" })).getAllByRole("listitem");
    expect(tags.map((t) => t.textContent)).toEqual(["a", "b", "c"]);
    const footer = screen.getByRole("link", { name: "Counties" }).closest("article")!.querySelector("footer")!;
    expect(footer.textContent).toBe("ARAna RuizUpdated today");
  });
});
