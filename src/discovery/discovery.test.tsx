import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../../stories/sampleCatalog";
import { AuthProvider, type AuthAdapter } from "../auth/AuthContext";
import { PortolanProvider } from "../context/PortolanContext";
import { DataCatalog } from "./DataCatalog";
import { CatalogHero } from "./CatalogHero";
import { DatasetCard } from "./DatasetCard";

afterEach(cleanup);

// The sample catalog restricts "Solar irradiance forecast" to the "subscriber" role; this user may open it.
const subscriber: AuthAdapter = { status: "signed-in", user: { id: "1", name: "Sam", roles: ["subscriber"] }, signIn() {}, signOut() {} };

function setup(onOpen = vi.fn(), auth: AuthAdapter = subscriber, pageSize = 0) {
  render(
    <AuthProvider adapter={auth}>
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <DataCatalog hero onOpen={onOpen} pageSize={pageSize} />
      </PortolanProvider>
    </AuthProvider>,
  );
  return onOpen;
}

const cards = () => screen.getAllByRole("article");

describe("DataCatalog", () => {
  it("shows six datasets a page and goes back to the first page when the search changes", async () => {
    setup(vi.fn(), subscriber, 6);
    await waitFor(() => expect(screen.getByRole("status", { name: "" }).textContent).toMatch(/^12 datasets/), { timeout: 5000 });
    expect(cards()).toHaveLength(6);
    const pager = screen.getByRole("navigation", { name: "Dataset pages" });
    expect((within(pager).getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(true);
    const first = cards()[0]!.textContent;
    fireEvent.click(within(pager).getByRole("button", { name: "Page 2" }));
    expect(within(pager).getByRole("button", { name: "Page 2" }).getAttribute("aria-current")).toBe("page");
    expect(cards()).toHaveLength(6);
    expect(cards()[0]!.textContent).not.toBe(first);
    expect((within(pager).getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search datasets" }), { target: { value: "wind" } });
    expect(cards()).toHaveLength(1);
    expect(screen.queryByRole("navigation", { name: "Dataset pages" })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search datasets" }), { target: { value: "" } });
    expect(screen.getByRole("button", { name: "Page 1" }).getAttribute("aria-current")).toBe("page");
  });

  it("keeps a short last page the shape of a full one when the cards fill the window", async () => {
    render(
      <AuthProvider adapter={subscriber}>
        <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
          <DataCatalog onOpen={vi.fn()} pageSize={5} fill />
        </PortolanProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByRole("status", { name: "" }).textContent).toMatch(/^12 datasets/), { timeout: 5000 });
    const spacers = () => document.querySelectorAll(".rgl-discover__spacer").length;
    expect(spacers()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(cards()).toHaveLength(2);
    // Hidden placeholders hold the other three places: the two real cards stay the size they are on a full page.
    expect(spacers()).toBe(3);
  });

  it('leaves out a collection marked "regolith:listed": false, which still loads for joins and links', async () => {
    // US counties only supports a join elsewhere in this catalog.
    const fetch: typeof sampleFetch = async (url, init) => {
      const res = await sampleFetch(url, init);
      if (!url.includes("counties/collection.json")) return res;
      const body = { ...(await res.json()), "regolith:listed": false };
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    };
    render(
      <AuthProvider adapter={subscriber}>
        <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={fetch}>
          <DataCatalog hero onOpen={vi.fn()} pageSize={0} />
        </PortolanProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByRole("status", { name: "" }).textContent).toMatch(/^11 datasets/), { timeout: 5000 });
    expect(screen.queryByText("US counties")).toBeNull();
  });

  it("leaves out a dataset the user can't open: no card, no search hit, no count, no filter option", async () => {
    setup(vi.fn(), { status: "signed-out", user: null, signIn() {}, signOut() {} });
    await waitFor(() => expect(screen.getByRole("status", { name: "" }).textContent).toMatch(/^11 datasets/), { timeout: 5000 });
    expect(cards()).toHaveLength(11);
    expect(screen.queryByText("Solar irradiance forecast")).toBeNull();
    expect(screen.queryByText(/No access|Restricted/)).toBeNull();
    // Its only licence and its keyword "solar" were the dataset's alone, so the filters don't offer them either.
    expect(within(screen.getByRole("group", { name: "License" })).queryByRole("checkbox", { name: /proprietary/ })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search datasets" }), { target: { value: "solar irradiance" } });
    expect(screen.queryAllByRole("article")).toHaveLength(0);
  });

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

describe("CatalogHero", () => {
  it("holds the place of a title, text, tags and numbers while the catalog loads, and drops the bars once they arrive", () => {
    const { container, rerender } = render(<CatalogHero query="" onQuery={() => {}} stats={[]} loading />);
    expect(container.querySelectorAll(".rgl-hero__pending")).toHaveLength(4);
    expect(screen.queryByRole("heading")).toBeNull();
    rerender(
      <CatalogHero query="" onQuery={() => {}} title="Data" text="All of it." topics={["a"]} onTopic={() => {}} stats={[{ value: 1, label: "dataset" }]} />,
    );
    expect(container.querySelectorAll(".rgl-hero__pending")).toHaveLength(0);
    expect(screen.getByRole("heading", { name: "Data" })).toBeTruthy();
  });

  it("holds no place for numbers when it is given none, so the page doesn't jump up once the catalog loads", () => {
    const { container } = render(<CatalogHero query="" onQuery={() => {}} loading />);
    expect(container.querySelector(".rgl-hero__pending--stats")).toBeNull();
    expect(container.querySelectorAll(".rgl-hero__pending")).toHaveLength(3);
  });
});

describe("cardSummary", () => {
  it("prefers the written summary and falls back to the description's first sentence", async () => {
    const { cardSummary } = await import("./DatasetCard");
    const base = { id: "a", title: "A", description: "First sentence here. Second one.", raw: {} } as unknown as Parameters<typeof cardSummary>[0];
    expect(cardSummary(base)).toBe("First sentence here.");
    expect(cardSummary({ ...base, raw: { "regolith:summary": "  A short pitch.  " } })).toBe("A short pitch.");
  });
});
