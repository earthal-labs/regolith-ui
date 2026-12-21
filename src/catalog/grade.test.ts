import { describe, expect, it } from "vitest";
import { findingArea, gradeCatalog } from "./grade";
import type { PortolanCatalog, PortolanCollection } from "./types";

const docs = [
  { rel: "describedby", href: "./README.md" },
  { rel: "agents", href: "./AGENTS.md" },
];

function collection(id: string, over: Partial<PortolanCollection> = {}, raw: Record<string, unknown> = {}): PortolanCollection {
  return {
    id,
    title: `${id} parcels`,
    keywords: [],
    url: `https://x.example/${id}/collection.json`,
    bbox: [0, 0, 1, 1],
    thumbnail: `https://x.example/${id}/thumb.png`,
    assets: [],
    styles: [{ key: "s", href: "s.json", title: "Default", isDefault: true }],
    itemLinks: [],
    columns: [{ name: "a", description: "The A" }],
    path: [],
    raw: { links: docs, updated: "2026-12-01T00:00:00Z", ...raw },
    ...over,
  };
}

function catalog(collections: PortolanCollection[], raw: Record<string, unknown> = {}): PortolanCatalog {
  return {
    id: "root",
    title: "Root",
    url: "https://x.example/catalog.json",
    catalogs: [],
    collections,
    raw: { links: docs, providers: [{ name: "Host", url: "https://host.example" }], ...raw },
  };
}

describe("gradeCatalog", () => {
  it("gives a tidy, checked catalog an A", () => {
    const g = gradeCatalog(catalog([collection("a"), collection("b")]), []);
    expect(g.grade).toBe("A");
    expect(g.ceiling).toBeUndefined();
    expect(g.areas.every((a) => a.grade === "A")).toBe(true);
  });

  it("grades each area and names the collections behind a lower grade", () => {
    const cats = catalog([collection("a", { thumbnail: undefined }), collection("b", { columns: [{ name: "x" }] }), collection("c")]);
    const g = gradeCatalog(cats, [{ severity: "warning", rule: "PTL-AST-010", dataset: "a" }]);
    const by = Object.fromEntries(g.areas.map((a) => [a.area, a]));
    expect(by.visuals).toMatchObject({ grade: "D", notes: [{ note: "thumbnailMissing", datasets: ["a"] }] });
    expect(by.machine!.grade).toBe("B");
    expect(by.machine!.notes.map((n) => n.note)).toEqual(["validatorWarnings", "columnsUndescribed"]);
    expect(g.grade).toBe("D");
  });

  it("raises the lowest area one step when every other area is an A", () => {
    const g = gradeCatalog(catalog([collection("a", { styles: [] })]), []);
    expect(g.areas.find((a) => a.area === "visuals")!.grade).toBe("B");
    expect(g.grade).toBe("A");
  });

  it("notes rasters that list no projection, and not those that do or that draw from tiles", () => {
    const cog = (fields: Record<string, unknown> = {}) => ({
      key: "data",
      href: "https://x.example/a.tif",
      type: "image/tiff; application=geotiff; profile=cloud-optimized",
      roles: ["data"],
      projCode: typeof fields["proj:code"] === "string" ? fields["proj:code"] : undefined,
      raw: { href: "https://x.example/a.tif", ...fields },
    });
    const tiles = {
      key: "tiles",
      href: "https://x.example/a.pmtiles",
      type: "application/vnd.pmtiles",
      roles: ["visual"],
      raw: { href: "https://x.example/a.pmtiles" },
    };
    const g = gradeCatalog(
      catalog([
        collection("bare", { assets: [cog()], columns: [] }),
        collection("listed", { assets: [cog({ "proj:code": "EPSG:32633" })], columns: [] }),
        collection("defined", { assets: [cog({ "proj:wkt2": 'PROJCRS["x"]' })], columns: [] }),
        collection("tiled", { assets: [tiles, cog()], columns: [] }),
      ]),
      [],
    );
    const machine = g.areas.find((a) => a.area === "machine")!;
    expect(machine).toMatchObject({ grade: "B", notes: [{ note: "projectionUnlisted", datasets: ["bare"] }] });
  });

  it("caps the grade at the validator's limit: D with errors, C never checked, F unreadable", () => {
    const good = catalog([collection("a")]);
    expect(gradeCatalog(good, [{ severity: "error", rule: "PTL-LIC-001" }])).toMatchObject({ grade: "D", ceiling: "D" });
    expect(gradeCatalog(good, null)).toMatchObject({ grade: "C", ceiling: "C" });
    expect(gradeCatalog(good, [{ severity: "error", rule: "PTL-GEN-000" }])).toMatchObject({ grade: "F", ceiling: "F" });
  });

  it("marks maintenance D with no way to reach the host or no dates at all", () => {
    const g = gradeCatalog(catalog([collection("a", {}, { updated: undefined })], { providers: [] }), []);
    const m = g.areas.find((a) => a.area === "maintenance")!;
    expect(m.grade).toBe("D");
    expect(m.notes.map((n) => n.note)).toEqual(["updatedMissingAll", "noContact"]);
  });

  it("reads documentation and naming from links and ids", () => {
    const g = gradeCatalog(catalog([collection("Parcels_2024_FINAL", { title: "Parcels_2024_FINAL" }, { links: [] })]), []);
    const by = Object.fromEntries(g.areas.map((a) => [a.area, a]));
    expect(by.documentation!.notes.map((n) => n.note)).toEqual(["readmeMissing", "agentsMissing"]);
    expect(by.organization!.notes.map((n) => n.note)).toEqual(["idsUntidy", "titleIsId"]);
  });

  it("counts each check warning against the area it is about", () => {
    expect([
      findingArea("PTL-VIZ-001"),
      findingArea("PTL-CAT-001"),
      findingArea("PTL-PRO-002"),
      findingArea("PTL-FIL-005"),
      findingArea("PTL-AST-010"),
    ]).toEqual(["visuals", "organization", "maintenance", "documentation", "machine"]);
    const g = gradeCatalog(catalog([collection("a"), collection("b"), collection("c")]), [{ severity: "warning", rule: "PTL-CAT-001", dataset: "a" }]);
    const by = Object.fromEntries(g.areas.map((a) => [a.area, a]));
    expect(by.machine!.grade).toBe("A");
    expect(by.organization).toMatchObject({ grade: "B", notes: [{ note: "validatorWarnings", datasets: ["a"] }] });
  });

  it("takes a declared default look (symbology, a join colour, wind) as a default style", () => {
    const join = { "regolith:join": { asset: "values", on: "g", color: { column: "t", stops: [[0, "#000"]] } } };
    const cats = catalog([
      collection("a", { styles: [] }, join),
      collection("b", { styles: [] }, { "regolith:symbology": { type: "stretch", min: 0, max: 1 } }),
      collection("c", { styles: [] }, { "regolith:wind": { u: {}, v: {} } }),
      collection("d", { styles: [] }, { "regolith:join": { asset: "values", on: "g" } }),
    ]);
    const visuals = gradeCatalog(cats, []).areas.find((a) => a.area === "visuals")!;
    expect(visuals.notes).toEqual([{ note: "noDefaultStyle", datasets: ["d"] }]);
  });
});
