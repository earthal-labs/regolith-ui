import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { brandColorVars, brandImageOk, contrastRatio, readableAccent, siteBrandFields, BRAND_DATA_URL_MAX } from "./brandCore";
import { createMemoryPortal, type MemoryPortalSeed } from "./memory";
import { PortalProvider } from "./PortalContext";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("style");
});

const seed = (signedIn: string | null): MemoryPortalSeed => ({
  signedIn,
  users: [
    { id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" },
    { id: "vic", name: "Vic Viewer", email: "vic@example.org", role: "viewer", status: "active" },
  ],
});

const catalog = { type: "Catalog", id: "c", stac_version: "1.0.0", description: "Test", title: "Test catalog", links: [] };
const fetchCatalog = async () => new Response(JSON.stringify(catalog), { status: 200, headers: { "content-type": "application/json" } });

describe("site brand rules", () => {
  it("keeps only safe pictures", () => {
    expect(brandImageOk("https://example.org/logo.svg")).toBe(true);
    expect(brandImageOk("/images/logo.png")).toBe(true);
    expect(brandImageOk("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(brandImageOk("data:image/svg+xml;base64,PHN2Zy8+")).toBe(true);
    expect(brandImageOk("javascript:alert(1)")).toBe(false);
    expect(brandImageOk("//evil.example/logo.png")).toBe(false);
    expect(brandImageOk("http://example.org/logo.png")).toBe(false);
    expect(brandImageOk("data:text/html;base64,PGgxPg==")).toBe(false);
    expect(brandImageOk("data:image/png;base64," + "A".repeat(BRAND_DATA_URL_MAX))).toBe(false);
  });

  it("sanitises a saved brand", () => {
    expect(siteBrandFields({ name: "  My site  ", logo: "javascript:x", favicon: "/f.png", accent: "#ABCDEF" })).toEqual({
      name: "My site",
      favicon: "/f.png",
      accent: "#abcdef",
    });
    expect(siteBrandFields({ accent: "red", name: " " })).toEqual({});
    expect(siteBrandFields({ language: " de-CH ", languageMenu: false })).toEqual({ language: "de-CH", languageMenu: false });
    expect(siteBrandFields({ language: "<script>", languageMenu: true })).toEqual({});
    expect(siteBrandFields({ name: "x".repeat(200) }).name).toHaveLength(80);
  });

  it("darkens a pale accent until white text on it is readable", () => {
    expect(readableAccent("#1d5fb8")).toBe("#1d5fb8");
    const pale = readableAccent("#ffd400");
    expect(contrastRatio(pale, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(brandColorVars("#ffd400")["--rgl-accent"]).toBe(pale);
    expect(brandColorVars(undefined)).toEqual({});
  });
});

describe("site brand in the portal", () => {
  it("is saved apart from the home page, kept when a save leaves it out, and shown to visitors", async () => {
    const p = createMemoryPortal(seed("ada"));
    await p.setFeatured({ items: [], groups: [], home: { title: "Hello" }, site: { name: "Our maps", accent: "#0f6f74", logo: "javascript:x" } });
    await p.setFeatured({ items: [], groups: [], home: { title: "Hello again" } });
    expect(await p.getFeatured()).toEqual({ items: [], groups: [], home: { title: "Hello again" }, site: { name: "Our maps", accent: "#0f6f74" } });
    p.signInAs(null);
    expect((await p.getFeatured()).site).toEqual({ name: "Our maps", accent: "#0f6f74" });
    p.signInAs("vic");
    await expect(p.setFeatured({ items: [], groups: [], site: { name: "Mine" } })).rejects.toThrow("doesn't allow");
  });

  it("names the site bar and the browser tab, and colours the page", async () => {
    const { CatalogPortalApp } = await import("../templates/CatalogPortalApp");
    const p = createMemoryPortal(seed("ada"));
    await p.setFeatured({ items: [], groups: [], site: { name: "Our maps", accent: "#0f6f74" } });
    p.signInAs(null);
    render(<CatalogPortalApp catalogUrl="https://x.test/catalog.json" title="Deploy name" fetch={fetchCatalog} portal={p} syncUrl={false} />);
    expect(await screen.findByText("Our maps", undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText("Deploy name")).toBeNull();
    await waitFor(() => expect(document.title).toBe("Our maps"), { timeout: 5000 });
    expect(document.documentElement.style.getPropertyValue("--rgl-accent")).toBe("#0f6f74");
  });

  it("Organization > Site saves the name and previews it on the page first", { timeout: 15_000 }, async () => {
    const { OrganizationPage } = await import("./organization");
    const { SiteBar } = await import("../templates/AppFrame");
    const { PortolanProvider } = await import("../context/PortolanContext");
    const p = createMemoryPortal(seed("ada"));
    render(
      <PortolanProvider catalogUrl="https://x.test/catalog.json" fetch={fetchCatalog}>
        <PortalProvider adapter={p}>
          <SiteBar title="Deploy name" links={[]} />
          <OrganizationPage />
        </PortalProvider>
      </PortolanProvider>,
    );
    fireEvent.click(await screen.findByRole("tab", { name: "Site" }, { timeout: 5000 }));
    // Each part of the form is a section, closed until opened.
    fireEvent.click(await screen.findByRole("button", { name: /^Brand/ }, { timeout: 5000 }));
    const field = await screen.findByLabelText("Site name", undefined, { timeout: 5000 });
    fireEvent.change(field, { target: { value: "Draft name" } });
    // The live bar shows the draft before anything is saved.
    // Generous timeouts: under CI load the Organization page and its tab can take over a second to settle.
    await waitFor(() => expect(screen.getAllByText("Draft name").length).toBeGreaterThan(0), { timeout: 5000 });
    expect((await p.getFeatured()).site).toBeUndefined();
    fireEvent.click(screen.getByRole("radio", { name: "Teal" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
    await waitFor(async () => expect((await p.getFeatured()).site).toEqual({ name: "Draft name", accent: "#0f6f74" }), { timeout: 5000 });
  });
});
