import { loadItemsFromMirror } from "./items";
import { toInstant } from "./time";
import type {
  BBox,
  ClassificationClass,
  PortolanAsset,
  CatalogLanguage,
  PortolanCatalog,
  PortolanCollection,
  PortolanItem,
  PortolanStyleRef,
  StacAsset,
  StacLink,
  TableColumn,
} from "./types";
import { resolveHref } from "./url";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface LoadOptions {
  /** Custom fetch, e.g. one that signs URLs or adds a token. Defaults to the global fetch. */
  fetch?: FetchLike;
  /** How many levels of nested catalogs to follow. Default 6. */
  maxDepth?: number;
  signal?: AbortSignal;
  /** HTTP cache mode for each request, e.g. "no-store" to re-read a catalog a pipeline has just updated. */
  cache?: RequestCache;
  /**
   * Read the catalog in this language (an RFC 5646 tag such as `de`) where it has a translation: every catalog and
   * collection with an `alternate` link to that language (Portolan's alternate-language trees) is read from it.
   * Anything not translated keeps its own language.
   */
  language?: string;
}

type Json = Record<string, unknown>;

export async function fetchJson(url: string, options: LoadOptions = {}): Promise<Json> {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const response = await doFetch(url, { signal: options.signal, cache: options.cache, headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`Could not load ${url}: HTTP ${response.status}`);
  }
  return (await response.json()) as Json;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function links(json: Json): StacLink[] {
  return Array.isArray(json.links) ? (json.links as StacLink[]).filter((l) => l && typeof l.href === "string") : [];
}

/** The language an object declares (STAC Language extension), if any. */
export function languageOf(json: Json): CatalogLanguage | undefined {
  const l = json.language as Json | undefined;
  const code = l && asString(l.code);
  if (!code) return undefined;
  return { code, name: asString(l.name), dir: l.dir === "rtl" ? "rtl" : undefined };
}

/** Whether a language tag matches a wanted one: `de-CH` matches `de`, and `de` matches `de-CH`. */
export function sameLanguage(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x === y || x.split("-")[0] === y.split("-")[0];
}

/** The languages an object is offered in: its own, its `languages` list and its `alternate` links' `hreflang`. */
function languagesOf(json: Json): CatalogLanguage[] {
  const out: CatalogLanguage[] = [];
  const own = languageOf(json);
  if (own) out.push(own);
  for (const l of Array.isArray(json.languages) ? (json.languages as Json[]) : []) {
    const code = l && asString(l.code);
    if (code) out.push({ code, name: asString(l.name), dir: l.dir === "rtl" ? "rtl" : undefined });
  }
  for (const link of links(json)) {
    const code = link.rel === "alternate" ? asString(link.hreflang) : undefined;
    if (code && isJsonLink(link)) out.push({ code });
  }
  return out;
}

const isJsonLink = (l: StacLink) => !l.type || /json/i.test(l.type);

/** Add languages to a list, one entry per tag, keeping the first name given for each. */
function mergeLanguages(into: CatalogLanguage[], more: CatalogLanguage[]) {
  for (const l of more) {
    const known = into.find((k) => k.code.toLowerCase() === l.code.toLowerCase());
    if (!known) into.push({ ...l });
    else if (!known.name && l.name) known.name = l.name;
  }
}

/** Parse one STAC asset into the library's shape, resolving its href against `base`. */
export function parseAsset(key: string, asset: StacAsset, base: string): PortolanAsset {
  const roles = Array.isArray(asset.roles) ? asset.roles.filter((r): r is string => typeof r === "string") : [];
  const size = typeof asset["file:size"] === "number" ? (asset["file:size"] as number) : undefined;
  const projCode = asString(asset["proj:code"]) ?? (typeof asset["proj:epsg"] === "number" ? `EPSG:${asset["proj:epsg"] as number}` : undefined);
  let classes = asset["classification:classes"] as ClassificationClass[] | undefined;
  if (!classes && Array.isArray(asset.bands) && asset.bands.length === 1) {
    classes = (asset.bands[0] as Json)["classification:classes"] as ClassificationClass[] | undefined;
  }
  return {
    key,
    href: resolveHref(asset.href, base),
    type: asString(asset.type),
    title: asString(asset.title),
    description: asString(asset.description),
    roles,
    size,
    projCode,
    classes: Array.isArray(classes) ? classes : undefined,
    raw: asset,
  };
}

/** Projection fields an item's properties give all of its assets (STAC: an asset's own value wins). */
const PROJ_FIELDS = ["proj:code", "proj:epsg", "proj:projjson", "proj:wkt2"];

function parseAssets(json: Json, base: string, inherited: Json = {}): PortolanAsset[] {
  const assets = (json.assets ?? {}) as Record<string, StacAsset>;
  return Object.entries(assets)
    .filter(([, a]) => a && typeof a.href === "string")
    .map(([key, a]) => parseAsset(key, { ...inherited, ...a }, base));
}

function firstBBox(json: Json): BBox | undefined {
  const bbox = (json.extent as Json | undefined)?.spatial as Json | undefined;
  const first = Array.isArray(bbox?.bbox) ? (bbox!.bbox as unknown[])[0] : undefined;
  if (Array.isArray(first) && first.length >= 4) {
    const n = first.map(Number);
    // 3D bboxes are [w, s, zmin, e, n, zmax].
    return (n.length === 6 ? [n[0], n[1], n[3], n[4]] : [n[0], n[1], n[2], n[3]]) as BBox;
  }
  return undefined;
}

/** Parse a STAC collection.json (already fetched) into a PortolanCollection. */
export function parseCollection(json: Json, url: string, path: string[] = []): PortolanCollection {
  const assets = parseAssets(json, url);
  const styles: PortolanStyleRef[] = assets
    .filter((a) => a.roles.includes("style"))
    .map((a) => ({ key: a.key, href: a.href, title: a.title ?? a.key, isDefault: a.roles.includes("default") }));
  // The spec: with one style, it is the default.
  if (styles.length === 1) styles[0]!.isDefault = true;
  styles.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));

  const temporal = ((json.extent as Json | undefined)?.temporal as Json | undefined)?.interval;
  const interval = Array.isArray(temporal) && Array.isArray(temporal[0]) ? (temporal[0] as (string | null)[]) : undefined;

  const columns: TableColumn[] = Array.isArray(json["table:columns"])
    ? (json["table:columns"] as TableColumn[]).filter((c) => c && typeof c.name === "string")
    : [];

  return {
    id: asString(json.id) ?? url,
    title: asString(json.title) ?? asString(json.id) ?? url,
    description: asString(json.description),
    license: asString(json.license),
    keywords: Array.isArray(json.keywords) ? (json.keywords as string[]) : [],
    url,
    bbox: firstBBox(json),
    temporal: interval ? [interval[0] ?? null, interval[1] ?? null] : undefined,
    // A still thumbnail first; an animated one (roles thumbnail + animated, e.g. a GIF of the forecast) plays where motion is welcome.
    thumbnail: (assets.find((a) => a.roles.includes("thumbnail") && !a.roles.includes("animated")) ?? assets.find((a) => a.roles.includes("thumbnail")))?.href,
    animatedThumbnail: assets.find((a) => a.roles.includes("thumbnail") && a.roles.includes("animated"))?.href,
    assets,
    styles,
    itemLinks: links(json)
      .filter((l) => l.rel === "item")
      .map((l) => resolveHref(l.href, url)),
    columns,
    path,
    language: languageOf(json),
    raw: json,
  };
}

/** Parse a STAC item into a PortolanItem. */
export function parseItem(json: Json, url: string): PortolanItem {
  const props = (json.properties ?? {}) as Json;
  const bbox = Array.isArray(json.bbox) && json.bbox.length >= 4 ? (json.bbox.map(Number) as number[]) : undefined;
  return {
    id: asString(json.id) ?? url,
    title: asString(props.title),
    url,
    bbox: bbox ? ((bbox.length === 6 ? [bbox[0], bbox[1], bbox[3], bbox[4]] : bbox.slice(0, 4)) as BBox) : undefined,
    // Canonical UTC ISO strings (see toInstant), so times from any producer compare equal.
    start: toInstant(props.datetime) ?? toInstant(props.start_datetime) ?? undefined,
    end: toInstant(props.end_datetime) ?? toInstant(props.datetime) ?? undefined,
    // Portolan writes proj:code on the item's properties, not on each asset.
    assets: parseAssets(json, url, Object.fromEntries(PROJ_FIELDS.filter((k) => props[k] !== undefined && props[k] !== null).map((k) => [k, props[k]]))),
    raw: json,
  };
}

/**
 * Load a Portolan (or plain STAC) catalog and every nested catalog and collection under it.
 * Follows `child` links; `item` links are not walked. With `language`, a catalog or collection that has an `alternate`
 * link to that language is read from its translation instead, and the root lists every language offered.
 */
export async function loadCatalog(url: string, options: LoadOptions = {}): Promise<PortolanCatalog> {
  // A relative catalog URL (./catalog/catalog.json on a static site) is read from the page's address, so make it
  // absolute first: child links and asset hrefs resolve against it, and a relative base can't resolve anything.
  if (typeof globalThis.location?.href === "string") url = resolveHref(url, globalThis.location.href);
  const maxDepth = options.maxDepth ?? 6;
  const seen = new Set<string>();
  const offered: CatalogLanguage[] = [];
  const wanted = options.language;

  /** The object in the wanted language: itself, or the translation its `alternate` link points to. */
  async function translated(href: string, json: Json): Promise<{ href: string; json: Json }> {
    mergeLanguages(offered, languagesOf(json));
    const own = languageOf(json);
    if (!wanted || (own && sameLanguage(own.code, wanted))) return { href, json };
    const link = links(json).find((l) => l.rel === "alternate" && isJsonLink(l) && typeof l.hreflang === "string" && sameLanguage(l.hreflang, wanted));
    if (!link) return { href, json };
    const altHref = resolveHref(link.href, href);
    try {
      const alt = await fetchJson(altHref, options);
      mergeLanguages(offered, languagesOf(alt));
      return { href: altHref, json: alt };
    } catch (e) {
      console.warn("[regolith-ui]", e);
      return { href, json };
    }
  }

  async function walk(catalogUrl: string, json: Json, depth: number, path: string[]): Promise<PortolanCatalog> {
    const title = asString(json.title) ?? asString(json.id) ?? catalogUrl;
    const node: PortolanCatalog = {
      id: asString(json.id) ?? catalogUrl,
      title,
      description: asString(json.description),
      url: catalogUrl,
      catalogs: [],
      collections: [],
      language: languageOf(json),
      raw: json,
    };
    if (depth >= maxDepth) return node;
    const children = links(json)
      .filter((l) => l.rel === "child")
      .map((l) => resolveHref(l.href, catalogUrl))
      .filter((href) => !seen.has(href) && seen.add(href));

    const results = await Promise.allSettled(children.map((href) => fetchJson(href, options).then((c) => ({ href, c }))));
    for (const result of results) {
      if (result.status !== "fulfilled") {
        console.warn("[regolith-ui]", result.reason);
        continue;
      }
      const { href, json: c } = await translated(result.value.href, result.value.c);
      if (c.type === "Collection") {
        node.collections.push(await withGroupedItems(parseCollection(c, href, path), options));
      } else if (c.type === "Catalog") {
        const childPath = [...path, asString(c.title) ?? asString(c.id) ?? href];
        node.catalogs.push(await walk(href, c, depth + 1, childPath));
      }
    }
    return node;
  }

  seen.add(url);
  const first = await translated(url, await fetchJson(url, options));
  const root = first.json;
  url = first.href;
  const withLanguages = (c: PortolanCatalog): PortolanCatalog => (offered.length > 1 ? { ...c, languages: offered } : c);
  if (root.type === "Collection") {
    // A collection URL on its own: wrap it so callers always get a catalog.
    return withLanguages({
      id: asString(root.id) ?? url,
      title: asString(root.title) ?? url,
      description: asString(root.description),
      url,
      catalogs: [],
      collections: [await withGroupedItems(parseCollection(root, url), options)],
      language: languageOf(root),
      raw: root,
    });
  }
  return withLanguages(await walk(url, root, 0, []));
}

/**
 * A collection may group its items under subcatalogs (one per forecast day, say), which Portolan asks for once a
 * collection holds twenty or more items. Follow its `child` catalogs, two levels at most, and add their `item` links to
 * the collection's own, in link order, so a grouped time series plays like a flat one.
 */
async function withGroupedItems(collection: PortolanCollection, options: LoadOptions): Promise<PortolanCollection> {
  const found: string[] = [];
  const seen = new Set<string>([collection.url]);
  async function follow(url: string, json: Json, depth: number): Promise<void> {
    const children = links(json)
      .filter((l) => l.rel === "child")
      .map((l) => resolveHref(l.href, url))
      .filter((href) => !seen.has(href) && seen.add(href));
    const fetched = await Promise.allSettled(children.map((href) => fetchJson(href, options).then((c) => ({ href, c }))));
    for (const result of fetched) {
      if (result.status !== "fulfilled" || result.value.c.type !== "Catalog") continue;
      const { href, c } = result.value;
      for (const l of links(c)) if (l.rel === "item") found.push(resolveHref(l.href, href));
      if (depth < 2) await follow(href, c, depth + 1);
    }
  }
  if (!links(collection.raw).some((l) => l.rel === "child")) return collection;
  await follow(collection.url, collection.raw, 1);
  return found.length ? { ...collection, itemLinks: [...collection.itemLinks, ...found.filter((h) => !collection.itemLinks.includes(h))] } : collection;
}

/** Every collection in a catalog tree, depth first, in link order. */
export function flattenCollections(catalog: PortolanCatalog): PortolanCollection[] {
  return [...catalog.collections, ...catalog.catalogs.flatMap(flattenCollections)];
}

/**
 * Load a collection's items: from its stac-geoparquet mirror in one request when it publishes one (Portolan's
 * `collection-mirror` asset), else one request per `item` link.
 */
export async function loadItems(collection: PortolanCollection, options: LoadOptions = {}): Promise<PortolanItem[]> {
  const mirrored = await loadItemsFromMirror(collection, options.fetch ?? globalThis.fetch.bind(globalThis), { signal: options.signal, cache: options.cache });
  if (mirrored) return mirrored;
  const results = await Promise.allSettled(collection.itemLinks.map((href) => fetchJson(href, options).then((json) => parseItem(json, href))));
  return results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

/**
 * The catalog with only the collections `keep` accepts, dropping sub-catalogs left empty. Used to hide collections a
 * user can't open: they should not appear, be counted or be found at all.
 */
export function pruneCatalog(catalog: PortolanCatalog, keep: (c: PortolanCollection) => boolean): PortolanCatalog {
  const collections = catalog.collections.filter(keep);
  const catalogs = catalog.catalogs.map((g) => pruneCatalog(g, keep)).filter((g) => g.collections.length || g.catalogs.length);
  return collections.length === catalog.collections.length && catalogs.length === catalog.catalogs.length && catalogs.every((g, i) => g === catalog.catalogs[i])
    ? catalog
    : { ...catalog, collections, catalogs };
}
