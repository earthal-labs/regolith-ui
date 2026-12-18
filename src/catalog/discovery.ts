import { renderPath } from "./render";
import type { PortolanCollection } from "./types";
import { isWebMap } from "./webmap";
import { english, type Translate } from "../i18n/core";
import type { MessageKey } from "../i18n/messages";

/**
 * Headless data discovery: what a dataset card shows about a collection, the facets a catalog can be filtered by (with
 * counts), text search with a relevance order, and sorting. Everything is read from plain STAC fields (`providers`,
 * `license`, `keywords`, `updated`, `extent`), so it works on any Portolan catalog.
 */

/** What an item is. "Map" is a web map (layers from the catalog, saved together), the rest are datasets. */
export type DatasetKind = "Raster" | "Vector" | "Table" | "Time series" | "Files" | "Map";

export interface DatasetFacts {
  kind: DatasetKind;
  /** Provider names, producers and hosts first, from STAC `providers`. */
  providers: string[];
  license?: string;
  keywords: string[];
  /** The group the collection sits in: the first catalog title on its path. */
  group?: string;
  /**
   * Who put the dataset in this catalog (the person or team that uploaded it), from a STAC `contacts` entry with the
   * role "publisher" (contacts extension). Not the data's source: that is `providers`.
   */
  publisher?: { name: string; image?: string };
  /** ISO time it was first published here: STAC `created`. */
  created?: string;
  /** ISO time of the last update: STAC `updated` on the collection. */
  updated?: string;
  /** Years covered, e.g. "2019 to 2025", "Since 2021", "2024". */
  span?: string;
  /** Total bytes of the collection's own assets, where the catalog publishes `file:size`. */
  bytes?: number;
}

function providerNames(raw: Record<string, unknown>): string[] {
  const list = Array.isArray(raw.providers) ? (raw.providers as unknown[]) : [];
  const rank = (roles: unknown) => (Array.isArray(roles) && roles.some((r) => r === "producer" || r === "licensor") ? 0 : 1);
  return list
    .filter((p): p is { name: string; roles?: unknown } => !!p && typeof (p as { name?: unknown }).name === "string")
    .map((p, i) => ({ name: p.name.trim(), rank: rank(p.roles), i }))
    .filter((p) => p.name)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((p) => p.name)
    .filter((n, i, all) => all.indexOf(n) === i);
}

function publisherOf(c: PortolanCollection): DatasetFacts["publisher"] {
  const list = Array.isArray(c.raw.contacts) ? (c.raw.contacts as unknown[]) : [];
  const contact = list.find(
    (x): x is { name?: unknown; organization?: unknown; roles?: unknown; logo?: { href?: unknown } } =>
      !!x && typeof x === "object" && Array.isArray((x as { roles?: unknown }).roles) && (x as { roles: unknown[] }).roles.includes("publisher"),
  );
  const name = typeof contact?.name === "string" ? contact.name : typeof contact?.organization === "string" ? contact.organization : undefined;
  if (!name?.trim()) return undefined;
  let image: string | undefined;
  if (typeof contact?.logo?.href === "string") {
    try {
      const url = new URL(contact.logo.href, c.url);
      if (/^(https?|data):$/.test(url.protocol)) image = url.href;
    } catch {
      // A malformed URL: initials instead.
    }
  }
  return { name: name.trim(), image };
}

const isTime = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

function year(iso: string | null | undefined): number | undefined {
  if (!iso) return undefined;
  const y = new Date(iso).getUTCFullYear();
  return Number.isFinite(y) ? y : undefined;
}

/** Years covered by a time extent, in words. */
export function spanLabel(temporal: PortolanCollection["temporal"], t: Translate = english): string | undefined {
  if (!temporal) return undefined;
  const a = year(temporal[0]);
  const b = year(temporal[1]);
  if (a === undefined && b === undefined) return undefined;
  if (a !== undefined && temporal[1] === null) return t("span.since", { year: String(a) });
  if (a === undefined) return t("span.until", { year: String(b) });
  if (b === undefined || a === b) return String(a);
  return t("span.range", { from: String(a), to: String(b) });
}

function kindOf(c: PortolanCollection): DatasetKind {
  if (isWebMap(c)) return "Map";
  const path = renderPath(c);
  if (path.kind === "cog") return "Raster";
  if (path.kind === "pmtiles" || path.kind === "geoparquet") return "Vector";
  if (path.kind === "items") return "Time series";
  if (path.kind === "join") return "Table";
  if (path.code === "render.projection") return "Raster";
  if (path.code === "render.noGeometry") return "Table";
  return "Files";
}

/** What a card or a facet needs to know about one collection. */
export function datasetFacts(c: PortolanCollection, t: Translate = english): DatasetFacts {
  const raw = c.raw;
  const sizes = c.assets.map((a) => a.size).filter((s): s is number => typeof s === "number" && s > 0);
  return {
    kind: kindOf(c),
    providers: providerNames(raw),
    license: c.license || undefined,
    keywords: c.keywords,
    group: c.path[0],
    publisher: publisherOf(c),
    created: isTime(raw.created) ? raw.created : undefined,
    updated: isTime(raw.updated) ? raw.updated : undefined,
    span: spanLabel(c.temporal, t),
    bytes: sizes.length ? sizes.reduce((a, b) => a + b, 0) : undefined,
  };
}

/** The facets a catalog can be narrowed by. */
export type FacetKey = "kind" | "provider" | "keyword" | "license" | "group";

export const FACET_TITLES: Record<FacetKey, string> = {
  kind: "Type",
  group: "Category",
  provider: "Provider",
  keyword: "Tag",
  license: "License",
};

/** Message keys for the facet titles, for a translated interface. */
export const FACET_KEYS = {
  kind: "facet.kind",
  group: "facet.group",
  provider: "facet.provider",
  keyword: "facet.keyword",
  license: "facet.license",
} as const satisfies Record<FacetKey, MessageKey>;

const KIND_KEYS = {
  Raster: "kind.raster",
  Vector: "kind.vector",
  Table: "kind.table",
  "Time series": "kind.timeSeries",
  Files: "kind.files",
  Map: "kind.map",
} as const satisfies Record<DatasetKind, MessageKey>;

/** A dataset kind as the interface shows it ("Raster", "Zeitreihe"). */
export function kindLabel(kind: string, t: Translate = english): string {
  const key = KIND_KEYS[kind as DatasetKind];
  return key ? t(key) : kind;
}

/** Chosen values per facet. Within a facet values are alternatives (OR); across facets all must hold (AND). */
export type FacetSelection = Partial<Record<FacetKey, string[]>>;

function valuesOf(f: DatasetFacts, key: FacetKey): string[] {
  switch (key) {
    case "kind":
      return [f.kind];
    case "provider":
      return f.providers;
    case "keyword":
      return f.keywords;
    case "license":
      return f.license ? [f.license] : [];
    case "group":
      return f.group ? [f.group] : [];
  }
}

function passes(f: DatasetFacts, selection: FacetSelection, skip?: FacetKey): boolean {
  for (const [key, chosen] of Object.entries(selection) as [FacetKey, string[] | undefined][]) {
    if (key === skip || !chosen?.length) continue;
    const have = valuesOf(f, key);
    if (!chosen.some((v) => have.includes(v))) return false;
  }
  return true;
}

export interface FacetOption {
  value: string;
  count: number;
}

/**
 * The options of one facet with how many datasets each would show, counted against the other facets' choices (so
 * picking a provider narrows the tag counts but not the provider list). Chosen options stay listed even at 0.
 * Ordered by count, then name.
 */
export function facetOptions(collections: PortolanCollection[], key: FacetKey, selection: FacetSelection = {}): FacetOption[] {
  const counts = new Map<string, number>();
  for (const c of collections) {
    const f = datasetFacts(c);
    const values = valuesOf(f, key);
    values.forEach((v) => counts.has(v) || counts.set(v, 0));
    if (!passes(f, selection, key)) continue;
    values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  }
  for (const v of selection[key] ?? []) if (!counts.has(v)) counts.set(v, 0);
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .filter((o) => o.count > 0 || selection[key]?.includes(o.value))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** How well a collection matches a search: 0 is no match. Title words count most, then tags and providers, then the description. */
export function searchScore(c: PortolanCollection, query: string): number {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const f = datasetFacts(c);
  const title = c.title.toLowerCase();
  const tags = [...f.keywords, ...f.providers, f.kind, f.group ?? "", c.id].join(" ").toLowerCase();
  const text = (c.description ?? "").toLowerCase();
  let score = 0;
  for (const w of words) {
    const s = (title.startsWith(w) ? 8 : title.includes(w) ? 5 : 0) + (tags.includes(w) ? 3 : 0) + (text.includes(w) ? 1 : 0);
    if (!s) return 0;
    score += s;
  }
  return score;
}

export type CatalogSort = "relevance" | "title" | "updated";

export interface DiscoverOptions {
  query?: string;
  selection?: FacetSelection;
  sort?: CatalogSort;
}

/** The collections that match a search and the chosen facets, in the chosen order. Relevance without a query keeps the catalog's order. */
export function discover(collections: PortolanCollection[], { query = "", selection = {}, sort = "relevance" }: DiscoverOptions = {}): PortolanCollection[] {
  const hits = collections.map((c, i) => ({ c, i, f: datasetFacts(c), score: searchScore(c, query) })).filter((h) => h.score > 0 && passes(h.f, selection));
  const time = (iso?: string | null) => (iso ? Date.parse(iso) : -Infinity);
  // Newest first: last updated, else published, else the end of the data's time extent.
  const latest = (h: (typeof hits)[number]) => h.f.updated ?? h.f.created ?? h.c.temporal?.[1];
  hits.sort((a, b) => {
    if (sort === "title") return a.c.title.localeCompare(b.c.title);
    if (sort === "updated") return time(latest(b)) - time(latest(a)) || a.i - b.i;
    return b.score - a.score || a.i - b.i;
  });
  return hits.map((h) => h.c);
}

/** Toggle one value of one facet, returning a new selection. */
export function toggleFacet(selection: FacetSelection, key: FacetKey, value: string): FacetSelection {
  const now = selection[key] ?? [];
  const next = now.includes(value) ? now.filter((v) => v !== value) : [...now, value];
  const out = { ...selection, [key]: next };
  if (!next.length) delete out[key];
  return out;
}

/** How long ago, in the fewest words: "today", "yesterday", "this week", "this month", else "in 2025". */
export function agoLabel(iso: string | undefined, now: Date = new Date(), t: Translate = english): string | undefined {
  if (!iso) return undefined;
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return undefined;
  const day = (ms: number) => Math.floor(ms / 86_400_000);
  // Calendar days in the viewer's time zone, so "yesterday" means yesterday where they are.
  const local = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = day(local(now) - local(new Date(time)));
  if (days <= 0) return t("ago.today");
  if (days === 1) return t("ago.yesterday");
  if (days < 7) return t("ago.week");
  if (days < 31) return t("ago.month");
  return t("ago.year", { year: String(new Date(time).getFullYear()) });
}

/**
 * A card's one line about freshness: "Published …" until the dataset has been updated since it was published, then
 * "Updated …". An update within an hour of publishing counts as the publishing itself.
 */
export function freshnessLabel(facts: Pick<DatasetFacts, "created" | "updated">, now: Date = new Date(), t: Translate = english): string | undefined {
  const { created, updated } = facts;
  const wasUpdated = updated !== undefined && (created === undefined || Date.parse(updated) - Date.parse(created) > 3_600_000);
  if (wasUpdated) return t("fresh.updated", { when: agoLabel(updated, now, t) });
  if (created) return t("fresh.published", { when: agoLabel(created, now, t) });
  return undefined;
}

/**
 * Whether a collection belongs in lists of datasets (the portal, gallery and catalog browser, their counts and search).
 * `"regolith:listed": false` leaves out one that only supports others, such as boundaries a `regolith:join` draws
 * through: it still loads, so joins and direct links work. Not a way to hide data: anyone can read the catalog.
 */
export function isListed(collection: { raw: Record<string, unknown> }): boolean {
  return collection.raw["regolith:listed"] !== false;
}
