import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import { createMemoryPortal, type MemoryPortalSeed } from "../portal/memory";
import { CatalogPortalApp } from "./CatalogPortalApp";
import { SitePage } from "./site";

afterEach(() => {
  cleanup();
  // The home page remembers its last text on this device; each test starts without it.
  localStorage.clear();
});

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

const tabs = (nav = "Site") =>
  within(screen.getByRole("navigation", { name: nav }))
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
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "Map"]));
    expect(await menuEntries()).toEqual(["Account", "My content", "Groups", "Organization"]);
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
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "Map"]));
    expect(screen.getByRole("link", { name: "Catalog" }).getAttribute("href")).toBe("./portal.html#datasets");
    expect(await menuEntries()).toEqual(["Account", "Notifications", "My content", "Groups", "Organization"]);
    expect(screen.getByRole("menuitem", { name: "Groups" }).getAttribute("href")).toBe("./portal.html#groups");
  });

  it("gives a viewer the same pages, and a signed-out visitor no menu", async () => {
    render(
      <SitePage catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={createMemoryPortal(seed("vic"))} portalHref="./portal.html" mapHref="./">
        <p>page</p>
      </SitePage>,
    );
    // Viewers may see the member list, so Organization stays; they can't change it (the page's own controls check).
    expect(await menuEntries()).toEqual(["Account", "My content", "Groups", "Organization"]);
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
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "Map*"]));
    expect(screen.queryByRole("button", { name: /^Account:/ })).toBeNull();
  });
});

describe("a Map tab", () => {
  const portal = (props: Partial<Parameters<typeof CatalogPortalApp>[0]>) => (
    <CatalogPortalApp
      catalogUrl={`${BASE}catalog.json`}
      fetch={fixtureFetch}
      home
      syncUrl={false}
      links={[{ label: "About", href: "./about.html" }]}
      {...props}
    />
  );

  it("leads to the site's map page, after Catalog and before the site's own links", async () => {
    render(portal({ mapHref: "./map.html" }));
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "Map", "About"]));
    expect(screen.getByRole("link", { name: "Map" }).getAttribute("href")).toBe("./map.html");
  });

  it("is left out of a site with no map page, and of one that switches it off", async () => {
    render(portal({}));
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "About"]));
    cleanup();
    render(portal({ mapHref: "./map.html", mapTab: false }));
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "About"]));
  });

  it("never second-guesses the site's own links: a link to the map page is drawn as well", async () => {
    render(portal({ mapHref: "./map.html", links: [{ label: "Our map", href: "./map.html#map=7.30/46.80000/8.23000" }] }));
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "Map", "Our map"]));
  });

  it("is the same on a page of your own, marked there as the page you are on, and in the interface language", async () => {
    render(
      <SitePage catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portalHref="./" mapHref="./map.html" current="map" language="de">
        <p>map</p>
      </SitePage>,
    );
    await waitFor(() => expect(tabs("Website")).toEqual(["Katalog", "Karte*"]));
  });
});

describe("while the site's name is on its way", () => {
  it("holds the tabs and the subtitle back, so they appear in place instead of sliding along when the name lands", async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => (release = r));
    const slow: typeof fixtureFetch = async (input) => {
      await held;
      return fixtureFetch(input);
    };
    render(
      <SitePage catalogUrl={`${BASE}catalog.json`} fetch={slow} portalHref="./" mapHref="./map.html" subtitle="Open data">
        <p>page</p>
      </SitePage>,
    );
    const bar = document.querySelector("header.rgl-portalbar")!;
    // The tabs are in the page (they don't depend on the catalog), behind a placeholder for the name.
    expect(bar.classList.contains("rgl-portalbar--pending")).toBe(true);
    expect(bar.querySelector(".rgl-portalbar__pending")).not.toBeNull();
    release();
    await waitFor(() => expect(bar.querySelector(".rgl-portalbar__name")?.textContent).toBe("Portolan Reference Catalog"));
    expect(bar.classList.contains("rgl-portalbar--pending")).toBe(false);
    expect(tabs()).toEqual(["Catalog", "Map"]);
  });

  it("the stylesheet hides what follows the name for exactly that long", () => {
    const css = readFileSync(resolve("src/styles/portal.css"), "utf8");
    const rule =
      /\.rgl-portalbar--pending \.rgl-portalbar__subtitle,\s*\.rgl-portalbar--pending \.rgl-portalbar__nav:not\(\.rgl-portalbar__nav--menu\) \{\s*visibility: hidden;\s*\}/;
    expect(rule.test(css)).toBe(true);
  });
});

describe("the site's name", () => {
  it("leads Home, with no back arrow beside it on any page", async () => {
    render(
      <CatalogPortalApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portal={createMemoryPortal(seed("ada"))}
        home
        initialItem="boundaries"
        syncUrl={false}
      />,
    );
    await waitFor(() => expect(tabs()).toEqual(["Catalog*"]));
    const bar = screen.getByRole("navigation", { name: "Site" }).closest("header")!;
    expect(within(bar).queryByRole("link", { name: /^Back/ })).toBeNull();
    expect(within(bar).queryByRole("button", { name: /^Back/ })).toBeNull();
    // The first thing in the bar is the name, as a link to Home.
    const name = bar.querySelector("a, button")!;
    expect(name.className).toBe("rgl-portalbar__home");
    fireEvent.click(name);
    await waitFor(() => expect(screen.queryByRole("link", { name: "Browse catalog" })).toBeTruthy());
    expect(tabs()).toEqual(["Catalog"]);
  });
});

describe("home page", () => {
  it("reads an app's default headline in the interface language until an administrator writes one", async () => {
    const homeDefaults = { title: { en: "Start exploring.", de: "Entdecken Sie los." }, tagline: "Maps and data." };
    const app = (language: string) => (
      <CatalogPortalApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portal={createMemoryPortal(seed(null))}
        home
        homeDefaults={homeDefaults}
        language={language}
        syncUrl={false}
      />
    );
    render(app("de"));
    expect(await screen.findByRole("heading", { level: 1, name: "Entdecken Sie los." })).toBeTruthy();
    expect(screen.getByText("Maps and data.")).toBeTruthy();
    cleanup();
    // A language the app gave no text for reads the English.
    render(app("fr"));
    expect(await screen.findByRole("heading", { level: 1, name: "Start exploring." })).toBeTruthy();
  });

  it("shows the saved design, edited on the Organization page, with no edit button on Home for anyone", async () => {
    const portal = createMemoryPortal(seed("ada"));
    await portal.setFeatured({ items: [], groups: [], home: { title: "County open data", tagline: "Maps and tables." } });
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={portal} home syncUrl={false} />);
    expect(await screen.findByRole("heading", { level: 1, name: "County open data" })).toBeTruthy();
    // Administrators get the same clean page as everyone else.
    expect(screen.queryByRole("button", { name: /edit home page/i })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /^Account:/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Organization" }));
    // Organization has a tab per section: Members, Site (with the Home page under it), and any an app adds.
    fireEvent.click(await screen.findByRole("tab", { name: "Site" }));
    expect(screen.queryByRole("tab", { name: "Home page" })).toBeNull();
    const title = (await screen.findByLabelText("Headline", undefined, { timeout: 5000 })) as HTMLInputElement;
    // The form holds the saved design before it is changed, so a slow load can't overwrite the edit.
    await waitFor(() => expect(title.value).toBe("County open data"), { timeout: 5000 });
    fireEvent.change(title, { target: { value: "Thurston data" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(async () => expect((await portal.getFeatured()).home?.title).toBe("Thurston data"), { timeout: 5000 });
    fireEvent.click(document.querySelector(".rgl-portalbar__home")!);
    expect(await screen.findByRole("heading", { level: 1, name: "Thurston data" }, { timeout: 5000 })).toBeTruthy();
  }, 20_000);

  it("with nothing featured, leads with the catalog's map, then its datasets", async () => {
    // The reference catalog plus a map of its own (an older "regolith:viewer"), as a weather catalog publishes.
    const withMap: typeof fixtureFetch = async (input, init) => {
      const res = await fixtureFetch(input, init);
      if (String(input) !== `${BASE}catalog.json`) return res;
      const root = (await res.json()) as Record<string, unknown>;
      return new Response(JSON.stringify({ ...root, "regolith:viewer": { visible: ["boundaries"] } }), { headers: { "content-type": "application/json" } });
    };
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={withMap} portal={createMemoryPortal(seed("ada"))} home syncUrl={false} />);
    await waitFor(() => expect(document.querySelectorAll(".rgl-home__tile").length).toBeGreaterThan(1), { timeout: 3000 });
    const tiles = [...document.querySelectorAll(".rgl-home__tile")].map((t) => t.textContent ?? "");
    expect(tiles[0]).toMatch(/ map/);
    expect(tiles.slice(1).some((t) => / map/.test(t))).toBe(false);
  });

  it("searches into Datasets", async () => {
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} portal={createMemoryPortal(seed("ada"))} home syncUrl={false} />);
    const box = await screen.findByRole("searchbox", { name: "Search datasets" });
    fireEvent.change(box, { target: { value: "roads" } });
    fireEvent.submit(box.closest("form")!);
    await waitFor(() => expect(tabs()).toContain("Catalog*"));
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
    await waitFor(() => expect(tabs()).toContain("Catalog*"));
    await screen.findByRole("button", { name: /^Account:/ });
    expect(screen.queryByRole("link", { name: "Add data" })).toBeNull();
    cleanup();
    render(<CatalogPortalApp catalogUrl={`${BASE}catalog.json`} fetch={fixtureFetch} addHref="./add.html" syncUrl={false} />);
    await screen.findByRole("link", { name: "Catalog" });
    expect(screen.queryByRole("link", { name: "Add data" })).toBeNull();
  });
});
