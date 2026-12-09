import { renderPath } from "./render";
import type { PortolanCollection } from "./types";

/**
 * Headless data discovery: what a dataset card shows about a collection, the facets a catalog can be filtered by (with
 * counts), text search with a relevance order, and sorting. Everything is read from plain STAC fields (`providers`,
 * `license`, `keywords`, `updated`, `extent`), so it works on any Portolan catalog.
 */

export type DatasetKind = "Raster" | "Vector" | "Table" | "Time series" | "Files";

export interface DatasetFacts {
  kind: DatasetKind;
  /** Provider names, producers and hosts first, from STAC `providers`. */
  providers: string[];
  license?: string;
  keywords: string[];
  /** The group the collection sits in: the first catalog title on its path. */
  group?: string;
  /** ISO time of the last update: STAC `updated` on the collection, else the end of its time extent. */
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

function year(iso: string | null | undefined): number | undefined {
  if (!iso) return undefined;
  const y = new Date(iso).getUTCFullYear();
  return Number.isFinite(y) ? y : undefined;
}

/** Years covered by a time extent, in words. */
export function spanLabel(temporal: PortolanCollection["temporal"]): string | undefined {
  if (!temporal) return undefined;
  const a = year(temporal[0]);
  const b = year(temporal[1]);
  if (a === undefined && b === undefined) return undefined;
  if (a !== undefined && temporal[1] === null) return `Since ${a}`;
  if (a === undefined) return `Until ${b}`;
  if (b === undefined || a === b) return String(a);
  return `${a} to ${b}`;
}

function kindOf(c: PortolanCollection): DatasetKind {
  const path = renderPath(c);
  if (path.kind === "cog") return "Raster";
  if (path.kind === "pmtiles" || path.kind === "geoparquet") return "Vector";
  if (path.kind === "items") return "Time series";
  if (path.kind === "join") return "Table";
  if (/COG/.test(path.reason)) return "Raster";
  if (/table/i.test(path.reason)) return "Table";
  return "Files";
}

/** What a card or a facet needs to know about one collection. */
export function datasetFacts(c: PortolanCollection): DatasetFacts {
  const raw = c.raw;
  const updated = typeof raw.updated === "string" ? raw.updated : (c.temporal?.[1] ?? undefined);
  const sizes = c.assets.map((a) => a.size).filter((s): s is number => typeof s === "number" && s > 0);
  return {
    kind: kindOf(c),
    providers: providerNames(raw),
    license: c.license || undefined,
    keywords: c.keywords,
    group: c.path[0],
    updated: updated && !Number.isNaN(Date.parse(updated)) ? updated : undefined,
    span: spanLabel(c.temporal),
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
  const time = (iso?: string) => (iso ? Date.parse(iso) : -Infinity);
  hits.sort((a, b) => {
    if (sort === "title") return a.c.title.localeCompare(b.c.title);
    if (sort === "updated") return time(b.f.updated) - time(a.f.updated) || a.i - b.i;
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

/** "Updated 3 days ago", "Updated Mar 2025": short and honest about age. */
export function updatedLabel(iso: string | undefined, now: Date = new Date()): string | undefined {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return undefined;
  const days = Math.floor((now.getTime() - t) / 86_400_000);
  if (days < 0) return `Updated ${new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}`;
  if (days === 0) return "Updated today";
  if (days === 1) return "Updated yesterday";
  if (days < 30) return `Updated ${days} days ago`;
  return `Updated ${new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}`;
}
