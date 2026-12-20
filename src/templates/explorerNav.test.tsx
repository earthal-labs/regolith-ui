// The map page's place in the site: the same tabs as the portal, with Map marked while the page is the open workspace,
// and Save only for people who may save.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE, fixtureFetch } from "../../test/fixtureFetch";
import type { WebMap } from "../catalog/webmap";
import { createMemoryPortal, type MemoryPortalSeed } from "../portal/memory";
import { createMemoryWebMaps } from "../webmap/adapter";
import { CatalogExplorerApp } from "./CatalogExplorerApp";

// The map itself needs WebGL; the bar and the tools around it don't.
vi.mock("../components/Map", () => ({
  DEFAULT_BASEMAP: "x",
  Map: ({ label }: { label: string; children?: ReactNode }) => <div role="region" aria-label={label} />,
}));

afterEach(cleanup);

const seed = (signedIn: string | null): MemoryPortalSeed => ({
  signedIn,
  latency: 0,
  users: [
    { id: "pat", name: "Pat Publisher", email: "pat@example.org", role: "publisher", status: "active" },
    { id: "vic", name: "Vic Viewer", email: "vic@example.org", role: "viewer", status: "active" },
  ],
  groups: [],
  items: {},
});
const pat = { id: "pat", name: "Pat Publisher" };
const parks: WebMap = { version: 1, title: "Parks", basemap: null, layers: [{ collection: "boundaries/us-counties" }] };

const tabs = () =>
  within(screen.getByRole("navigation", { name: "Site" }))
    .getAllByRole("link")
    .map((a) => `${a.textContent}${a.getAttribute("aria-current") ? "*" : ""}`);
const tools = async () => within(await screen.findByRole("navigation", { name: "Map tools" }, { timeout: 5000 }));

describe("the map page in the site bar", () => {
  it("has the portal's tabs, with Map marked as the page you are on", async () => {
    render(
      <CatalogExplorerApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portalHref="./portal.html"
        links={[{ label: "About", href: "./about.html" }]}
      />,
    );
    await waitFor(() => expect(tabs()).toEqual(["Catalog", "Map*", "About"]));
  });

  it("keeps only the site's own links when the Map tab is switched off", async () => {
    render(
      <CatalogExplorerApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        portalHref="./portal.html"
        mapTab={false}
        links={[{ label: "About", href: "./about.html" }]}
      />,
    );
    await waitFor(() => expect(tabs()).toEqual(["About"]));
  });

  it("beside a saved map, leads to a new map and isn't marked: a saved map is not the open workspace", async () => {
    const webMaps = createMemoryWebMaps({ owner: pat, maps: [{ id: "m1", map: parks, owner: pat }] });
    render(
      <CatalogExplorerApp
        catalogUrl={`${BASE}catalog.json`}
        fetch={fixtureFetch}
        webMaps={webMaps}
        webMap="m1"
        portalHref="./portal.html"
        newMapHref="./new"
      />,
    );
    await tools();
    expect(tabs()).toEqual(["Catalog", "Map"]);
    expect(screen.getByRole("link", { name: "Map" }).getAttribute("href")).toBe("./new");
  });
});

describe("Save in the map viewer", () => {
  const viewer = (signedIn: string | null) => (
    <CatalogExplorerApp
      catalogUrl={`${BASE}catalog.json`}
      fetch={fixtureFetch}
      webMaps={createMemoryWebMaps({ owner: signedIn ? { id: signedIn, name: signedIn } : undefined })}
      portal={createMemoryPortal(seed(signedIn))}
      portalHref="./portal.html"
    />
  );

  it("is a tool for someone who may save maps", async () => {
    render(viewer("pat"));
    expect((await tools()).getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("isn't shown to a viewer or a visitor, who keep every other tool", async () => {
    for (const who of ["vic", null]) {
      render(viewer(who));
      const bar = await tools();
      expect(bar.getByRole("button", { name: "Layers" })).toBeTruthy();
      expect(bar.getByRole("button", { name: "Share" })).toBeTruthy();
      expect(bar.queryByRole("button", { name: "Save" })).toBeNull();
      cleanup();
    }
  });
});
