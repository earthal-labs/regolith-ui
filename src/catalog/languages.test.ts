// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadCatalog, sameLanguage } from "./load";

const json = (type: "Catalog" | "Collection", id: string, title: string, code: string, links: object[], extra: object = {}) => ({
  type,
  id,
  title,
  description: title,
  language: { code, name: code === "de" ? "Deutsch" : code === "fr" ? "Français" : "English" },
  links,
  ...(type === "Collection" ? { extent: { spatial: { bbox: [[0, 0, 1, 1]] }, temporal: { interval: [[null, null]] } }, license: "CC-BY-4.0", assets: {} } : {}),
  ...extra,
});

/** A German source tree with a French translation of the root and of one of its two collections (Portolan's layout). */
const files: Record<string, object> = {
  "https://x.test/catalog.json": json("Catalog", "root", "Umweltdaten", "de", [
    { rel: "child", href: "./laerm/collection.json" },
    { rel: "child", href: "./wasser/collection.json" },
    { rel: "alternate", href: "./fr/catalog.json", type: "application/json", hreflang: "fr", title: "Französisch" },
  ]),
  "https://x.test/laerm/collection.json": json("Collection", "laerm", "Lärm", "de", [
    { rel: "alternate", href: "../fr/laerm/collection.json", type: "application/json", hreflang: "fr" },
  ]),
  "https://x.test/wasser/collection.json": json("Collection", "wasser", "Wasser", "de", []),
  "https://x.test/fr/catalog.json": json("Catalog", "root", "Données environnementales", "fr", [
    { rel: "child", href: "./laerm/collection.json" },
    // Not translated: the French tree links the German collection.
    { rel: "child", href: "../wasser/collection.json", hreflang: "de" },
    { rel: "alternate", href: "../catalog.json", type: "application/json", hreflang: "de" },
  ]),
  "https://x.test/fr/laerm/collection.json": json("Collection", "laerm", "Bruit", "fr", [
    { rel: "alternate", href: "../../laerm/collection.json", type: "application/json", hreflang: "de" },
  ]),
};
const fetch = async (url: string) => (files[url] ? new Response(JSON.stringify(files[url])) : new Response("not found", { status: 404 }));

describe("translated catalogs", () => {
  it("reads the source language by default and lists every language offered", async () => {
    const c = await loadCatalog("https://x.test/catalog.json", { fetch });
    expect(c.title).toBe("Umweltdaten");
    expect(c.language?.code).toBe("de");
    expect(c.languages?.map((l) => l.code)).toEqual(["de", "fr"]);
    expect(c.collections.map((x) => x.title)).toEqual(["Lärm", "Wasser"]);
  });

  it("reads each object from its translation where there is one, keeping the same ids, and the rest in its own language", async () => {
    const c = await loadCatalog("https://x.test/catalog.json", { fetch, language: "fr-CH" });
    expect(c.title).toBe("Données environnementales");
    expect(c.url).toBe("https://x.test/fr/catalog.json");
    expect(c.collections.map((x) => [x.id, x.title, x.language?.code])).toEqual([
      ["laerm", "Bruit", "fr"],
      ["wasser", "Wasser", "de"],
    ]);
    // The same list, in the same order, whichever language is shown.
    expect(c.languages?.map((l) => l.code)).toEqual(["de", "fr"]);
  });

  it("starts from a translated root and switches back to the source", async () => {
    const c = await loadCatalog("https://x.test/fr/catalog.json", { fetch, language: "de" });
    expect(c.title).toBe("Umweltdaten");
    expect(c.collections.map((x) => x.title)).toEqual(["Lärm", "Wasser"]);
  });

  it("leaves a catalog without the wanted language as it is, and lists no languages for a one-language catalog", async () => {
    const c = await loadCatalog("https://x.test/catalog.json", { fetch, language: "it" });
    expect(c.title).toBe("Umweltdaten");
    const plain = await loadCatalog("https://x.test/wasser/collection.json", { fetch });
    expect(plain.languages).toBeUndefined();
  });

  it("matches language tags by their primary language", () => {
    expect(sameLanguage("de-CH", "de")).toBe(true);
    expect(sameLanguage("de", "DE-ch")).toBe(true);
    expect(sameLanguage("fr", "de")).toBe(false);
  });
});
