// @vitest-environment node
import { describe, expect, it } from "vitest";
import { cleanSiteContent, siteFeatured } from "./siteContent";
import { viewerConfig } from "./viewer";

describe("site settings without a backend", () => {
  it("keeps known fields of the right type and drops the rest", () => {
    const site = cleanSiteContent({
      items: ["parks", 3, ""],
      home: { title: " Open data ", align: "middle", search: "yes", featured: false },
      site: { name: "City maps", logo: "javascript:alert(1)", accent: "#0F6F74", language: "de", languages: ["de", "fr", "<x>"] },
      footer: [{ label: "Privacy", href: "/privacy" }, { label: "No address" }],
      banner: { message: "Maintenance on Sunday", tone: "loud" },
      map: { bbox: [5, 45, 11, 48], units: "furlongs", basemap: "city" },
      extra: { anything: true },
    });
    expect(site).toEqual({
      items: ["parks"],
      home: { title: "Open data", featured: false },
      site: { name: "City maps", accent: "#0f6f74", language: "de", languages: ["de", "fr"] },
      footer: [{ label: "Privacy", href: "/privacy" }],
      // A banner written in the catalog is on unless it says otherwise.
      banner: { message: "Maintenance on Sunday", enabled: true },
      map: { bbox: [5, 45, 11, 48], basemap: "city" },
    });
    expect(cleanSiteContent("nope")).toBeUndefined();
    expect(cleanSiteContent({ home: { title: 5 } })).toBeUndefined();
  });

  it("comes from the catalog's viewer settings, and the app's own win key by key", () => {
    const fromCatalog = viewerConfig({ "regolith:viewer": { site: { site: { name: "From the catalog" }, home: { title: "Catalog home" } } } }).site;
    expect(fromCatalog).toEqual({ site: { name: "From the catalog" }, home: { title: "Catalog home" } });
    expect(siteFeatured(fromCatalog, { site: { name: "From the app" } })).toEqual({
      items: [],
      groups: [],
      site: { name: "From the app" },
      home: { title: "Catalog home" },
    });
    expect(siteFeatured(undefined, undefined)).toBeNull();
  });
});
