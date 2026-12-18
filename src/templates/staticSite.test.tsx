import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CatalogPortalApp } from "./CatalogPortalApp";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("style");
});

const catalog = {
  type: "Catalog",
  id: "c",
  stac_version: "1.0.0",
  description: "Test",
  title: "Test catalog",
  links: [],
  "regolith:viewer": {
    site: {
      site: { name: "Catalog's own name" },
      home: { title: "Open data for everyone", tagline: "Maps and tables." },
      footer: [{ label: "Privacy", href: "/privacy" }],
      banner: { message: "Planned maintenance on Sunday." },
    },
  },
};
const fetchCatalog = async () => new Response(JSON.stringify(catalog), { status: 200, headers: { "content-type": "application/json" } });

describe("a site with no backend", () => {
  it("takes its name, Home, footer and banner from the catalog, with the app's settings winning", async () => {
    render(
      <CatalogPortalApp
        catalogUrl="https://x.test/catalog.json"
        title="Deploy name"
        fetch={fetchCatalog}
        home
        syncUrl={false}
        site={{ site: { name: "City maps" } }}
      />,
    );
    expect(await screen.findByText("Open data for everyone", undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText("Maps and tables.")).toBeTruthy();
    expect(screen.getAllByText("City maps").length).toBeGreaterThan(0);
    expect(screen.queryByText("Catalog's own name")).toBeNull();
    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
    expect(screen.getByText("Planned maintenance on Sunday.")).toBeTruthy();
    await waitFor(() => expect(document.title).toBe("City maps"));
  });

  it("shows nothing that needs a backend", async () => {
    render(<CatalogPortalApp catalogUrl="https://x.test/catalog.json" fetch={fetchCatalog} home syncUrl={false} />);
    await screen.findByText("Open data for everyone", undefined, { timeout: 5000 });
    for (const name of [/sign in/i, /organization/i, /groups/i, /my content/i, /add data/i]) {
      expect(screen.queryByRole("link", { name })).toBeNull();
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });
});
