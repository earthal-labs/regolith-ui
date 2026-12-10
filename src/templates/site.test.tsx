import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { createMemoryPortal, type MemoryPortalSeed } from "../portal/memory";
import { CatalogPortalApp } from "./CatalogPortalApp";
import { SitePage } from "./site";

afterEach(cleanup);

const seed = (signedIn: string | null): MemoryPortalSeed => ({
  signedIn,
  latency: 0,
  users: [
    { id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" },
    { id: "vic", name: "Vic Viewer", email: "vic@example.org", role: "viewer", status: "active" },
  ],
  groups: [],
  items: {},
});

const tabs = () =>
  within(screen.getByRole("navigation", { name: "Site" }))
    .getAllByRole("link")
    .map((a) => `${a.textContent}${a.getAttribute("aria-current") ? "*" : ""}`);

/** Opens the user menu and lists its entries. */
async function menuEntries(): Promise<string[]> {
  fireEvent.click(await screen.findByRole("button", { name: /^Account:/ }));
  return screen.getAllByRole("menuitem").map((m) => m.textContent ?? "");
}

describe("one site bar on every page", () => {
  it("gives the portal and an app page the same tabs and the same user menu, by role", async () => {
    const portal = createMemoryPortal(seed("ada"));
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={portal} home mapHref="./" syncUrl={false} />);
    await waitFor(() => expect(tabs()).toEqual(["Home*", "Datasets", "Map"]));
    expect(await menuEntries()).toEqual(["My content", "Groups", "Organization", "Settings"]);
    cleanup();

    render(
      <SitePage
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portal={createMemoryPortal(seed("ada"))}
        portalHref="./portal.html"
        home
        mapHref="./"
        notificationsHref="./notifications.html"
      >
        <h1>Add data</h1>
      </SitePage>,
    );
    await waitFor(() => expect(tabs()).toEqual(["Home", "Datasets", "Map"]));
    expect(screen.getByRole("link", { name: "Datasets" }).getAttribute("href")).toBe("./portal.html#datasets");
    expect(await menuEntries()).toEqual(["Notifications", "My content", "Groups", "Organization", "Settings"]);
    expect(screen.getByRole("menuitem", { name: "Groups" }).getAttribute("href")).toBe("./portal.html#groups");
  });

  it("gives a viewer the same pages, and a signed-out visitor no menu", async () => {
    render(
      <SitePage catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={createMemoryPortal(seed("vic"))} portalHref="./portal.html" mapHref="./">
        <p>page</p>
      </SitePage>,
    );
    // Viewers may see the member list, so Organization stays; they can't change it (the page's own controls check).
    expect(await menuEntries()).toEqual(["My content", "Groups", "Organization", "Settings"]);
    cleanup();
    render(
      <SitePage
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portal={createMemoryPortal(seed(null))}
        portalHref="./portal.html"
        mapHref="./"
        current="map"
      >
        <p>map</p>
      </SitePage>,
    );
    await waitFor(() => expect(tabs()).toEqual(["Datasets", "Map*"]));
    expect(screen.queryByRole("button", { name: /^Account:/ })).toBeNull();
  });
});

describe("the way back", () => {
  it("is an arrow at the far left of the bar, named for where it goes", async () => {
    render(
      <CatalogPortalApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portal={createMemoryPortal(seed("ada"))}
        initialItem="boundaries"
        syncUrl={false}
      />,
    );
    const back = await screen.findByRole("link", { name: "Back to all datasets" });
    const bar = back.closest("header")!;
    // First focusable thing in the bar, before the name and the tabs.
    expect(bar.querySelector("a, button")).toBe(back);
    expect(back.textContent).toBe("");
    fireEvent.click(back);
    await waitFor(() => expect(screen.queryByRole("link", { name: "Back to all datasets" })).toBeNull());
  });
});

describe("home page", () => {
  it("shows the saved title and lets an administrator edit it; a viewer can't", async () => {
    const portal = createMemoryPortal(seed("ada"));
    await portal.setFeatured({ items: [], groups: [], home: { title: "County open data", tagline: "Maps and tables." } });
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={portal} home syncUrl={false} />);
    expect(await screen.findByRole("heading", { level: 1, name: "County open data" })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Edit home page" }));
    const title = screen.getByLabelText("Title");
    fireEvent.change(title, { target: { value: "Thurston data" } });
    // jsdom has no showModal, so the dialog's contents count as hidden.
    fireEvent.click(screen.getByRole("button", { name: "Save", hidden: true }));
    expect(await screen.findByRole("heading", { level: 1, name: "Thurston data" })).toBeTruthy();
    expect((await portal.getFeatured()).home?.title).toBe("Thurston data");
    cleanup();

    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={createMemoryPortal(seed("vic"))} home syncUrl={false} />);
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(tabs()).toContain("Home*"));
    expect(screen.queryByRole("button", { name: "Edit home page" })).toBeNull();
  });

  it("searches into Datasets", async () => {
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={createMemoryPortal(seed("ada"))} home syncUrl={false} />);
    const box = await screen.findByRole("searchbox", { name: "Search datasets" });
    fireEvent.change(box, { target: { value: "roads" } });
    fireEvent.submit(box.closest("form")!);
    await waitFor(() => expect(tabs()).toContain("Datasets*"));
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("roads");
  });

  it("keeps only safe pictures", async () => {
    const portal = createMemoryPortal(seed("ada"));
    await portal.setFeatured({ items: [], groups: [], home: { image: "javascript:alert(1)" } });
    expect((await portal.getFeatured()).home?.image).toBeUndefined();
    await portal.setFeatured({ items: [], groups: [], home: { image: "https://example.org/a.jpg" } });
    expect((await portal.getFeatured()).home?.image).toBe("https://example.org/a.jpg");
    // A save that leaves home out keeps it.
    await portal.setFeatured({ items: ["x"], groups: [] });
    expect((await portal.getFeatured()).home?.image).toBe("https://example.org/a.jpg");
  });
});

describe("Add data on the Datasets page", () => {
  it("shows for roles that can add content, as a button, not a tab", async () => {
    render(
      <CatalogPortalApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portal={createMemoryPortal(seed("ada"))}
        addHref="./add.html"
        syncUrl={false}
      />,
    );
    const button = await screen.findByRole("link", { name: "Add data" });
    expect(button.getAttribute("href")).toBe("./add.html");
    expect(button.closest("nav")).toBeNull();
  });

  it("never shows for a viewer, or without a portal to ask", async () => {
    render(
      <CatalogPortalApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portal={createMemoryPortal(seed("vic"))}
        addHref="./add.html"
        syncUrl={false}
      />,
    );
    await waitFor(() => expect(tabs()).toContain("Datasets*"));
    await screen.findByRole("button", { name: /^Account:/ });
    expect(screen.queryByRole("link", { name: "Add data" })).toBeNull();
    cleanup();
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} addHref="./add.html" syncUrl={false} />);
    await screen.findByRole("link", { name: "Datasets" });
    expect(screen.queryByRole("link", { name: "Add data" })).toBeNull();
  });
});
