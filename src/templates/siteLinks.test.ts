import { describe, expect, it } from "vitest";
import { siteLinks, type SiteLinksPortal } from "./siteLinks";

const as = (privileges: string[], signedIn = true): SiteLinksPortal => ({
  self: signedIn ? { id: "u", role: "x", status: "active", privileges, groups: [] } : null,
  can: (p) => signedIn && privileges.includes(p),
});
const labels = (l: { label: string }[]) => l.map((x) => x.label);

describe("siteLinks", () => {
  it("gives every page the same tabs in the same order", () => {
    const opts = { portalHref: "./portal.html", mapHref: "./" };
    const admin = as(["members:view", "portal:configure"]);
    expect(labels(siteLinks({ ...opts, current: "datasets" }, admin))).toEqual(["Datasets", "Groups", "My content", "Organization", "Map"]);
    expect(labels(siteLinks({ ...opts, current: "map" }, admin))).toEqual(["Datasets", "Groups", "My content", "Organization", "Map"]);
    expect(siteLinks(opts, admin).map((l) => l.href)).toEqual([
      "./portal.html",
      "./portal.html#groups",
      "./portal.html#content",
      "./portal.html#organization",
      "./",
    ]);
  });

  it("leaves out tabs a role can't use", () => {
    const opts = { portalHref: "./portal.html", mapHref: "./" };
    expect(labels(siteLinks(opts, as([], false)))).toEqual(["Datasets", "Groups", "Map"]);
    expect(labels(siteLinks(opts, as([])))).toEqual(["Datasets", "Groups", "My content", "Map"]);
    expect(labels(siteLinks(opts, as(["portal:configure"])))).toContain("Organization");
    expect(labels(siteLinks(opts, null))).toEqual(["Datasets", "Map"]);
  });

  it("marks the current tab, or the section a page sits in", () => {
    const l = siteLinks({ portalHref: "p", mapHref: "m", current: "map" }, null);
    expect(l.map((x) => x.current)).toEqual([false, true]);
    const inside = siteLinks({ portalHref: "p", inside: "datasets" }, null);
    expect(inside[0]!.current).toBe("section");
  });

  it("without a portal page, only the map and extra links", () => {
    expect(labels(siteLinks({ mapHref: "./", links: [{ label: "Docs", href: "/docs" }] }, as([])))).toEqual(["Map", "Docs"]);
  });

  it("drops a hash already on the portal address", () => {
    expect(siteLinks({ portalHref: "/p#item=x" }, as([]))[1]!.href).toBe("/p#groups");
  });
});
