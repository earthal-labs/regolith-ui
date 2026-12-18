// Web maps: a saved arrangement of catalog layers (which, in what order, how each is drawn and named), a view and a
// basemap, kept as a small JSON document. The data stays in the catalog; a web map only points at collections by id.
// A catalog can publish web maps itself (`"regolith:webmaps"` on its root catalog.json), and an app can save them
// through a WebMapAdapter. Either way they show in the portal as items of kind "Map", next to the datasets.
import { english, type Translate } from "../i18n/core";
import { parseSymbology, type Symbology } from "./symbology";
import type { BBox, PortolanCatalog, PortolanCollection } from "./types";
import { VIEWER_TOOLS, viewerConfig, type ViewerBookmark, type ViewerTool } from "./viewer";

/** One layer of a web map: a catalog collection and how it is shown. */
export interface WebMapLayer {
  /** The collection id. */
  collection: string;
  /** For a layer from outside the catalog: the STAC collection.json (or catalog.json) it was added from. */
  url?: string;
  /** Switched on when the map opens. Default true. */
  visible?: boolean;
  /** The name shown for it in this map, when it isn't the collection's title. */
  title?: string;
  /** 0 to 1. Default 1. */
  opacity?: number;
  /** How it is coloured in this map (the Symbology panel's JSON). Default the collection's own. */
  symbology?: Symbology;
}

export interface WebMapView {
  /** [longitude, latitude]. */
  center: [number, number];
  zoom: number;
  bearing?: number;
  pitch?: number;
}

/** A web map document, format version 1. */
export interface WebMap {
  version: 1;
  title: string;
  /** One line for cards. */
  summary?: string;
  /** Longer plain text for the item page. Render it as text. */
  description?: string;
  tags?: string[];
  /** Where the map opens. Without it, the map fits its layers. */
  view?: WebMapView;
  /** The basemap's style URL, null for no basemap. Absent: the app's default. */
  basemap?: string | null;
  /** The basemap's id in the app's basemap list; wins over `basemap` where the app still offers it. */
  basemapId?: string;
  /** Bottom first: the last layer draws on top. */
  layers: WebMapLayer[];
  bookmarks?: ViewerBookmark[];
  /** The tool panels the viewer offers, in order. Absent: the app's default. */
  tools?: ViewerTool[];
}

/** A web map as stored by a backend or published by a catalog: its id, the document, and who made it when. */
export interface WebMapRecord {
  id: string;
  map: WebMap;
  /** Who saved it. */
  owner?: { id: string; name?: string; imageUrl?: string };
  created?: string;
  updated?: string;
  /** Changes on every save. Pass it back to update so two people saving at once can't overwrite each other. */
  revision?: number;
  /** Whether the current person may save over it (or delete it). Default false. */
  canEdit?: boolean;
  /** "catalog" for maps the catalog publishes (read-only here); "saved" for maps from a WebMapAdapter. */
  source?: "catalog" | "saved";
}

/** The field on a synthesised collection that marks it as a web map and holds its record. */
export const WEBMAP_FIELD = "regolith:webmap";

/** The largest web map document accepted, as JSON. A map is a list of layer ids and styles, so this is generous. */
export const MAX_WEBMAP_BYTES = 256 * 1024;
const MAX_LAYERS = 200;
const MAX_TEXT = { title: 200, summary: 500, description: 20_000, tag: 60, tags: 30 };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
function text(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

function parseView(v: unknown): WebMapView | undefined {
  if (!isObj(v) || !Array.isArray(v.center) || v.center.length !== 2 || !finite(v.zoom)) return undefined;
  const [lng, lat] = v.center as unknown[];
  if (!finite(lng) || !finite(lat) || lat < -90 || lat > 90) return undefined;
  const view: WebMapView = { center: [((((lng + 180) % 360) + 360) % 360) - 180, lat], zoom: Math.min(24, Math.max(0, v.zoom)) };
  if (finite(v.bearing) && v.bearing !== 0) view.bearing = v.bearing;
  if (finite(v.pitch) && v.pitch > 0) view.pitch = Math.min(85, v.pitch);
  return view;
}

function parseBBox(v: unknown): BBox | undefined {
  if (!Array.isArray(v) || v.length !== 4 || !v.every(finite)) return undefined;
  const [w, s, e, n] = v as BBox;
  return s <= n ? [w, s, e, n] : undefined;
}

function parseLayer(v: unknown): WebMapLayer | undefined {
  if (!isObj(v) || typeof v.collection !== "string" || !v.collection) return undefined;
  const layer: WebMapLayer = { collection: v.collection };
  if (typeof v.url === "string" && /^https?:\/\//i.test(v.url) && v.url.length <= 2000) layer.url = v.url;
  if (v.visible === false) layer.visible = false;
  const title = text(v.title, MAX_TEXT.title);
  if (title) layer.title = title;
  if (finite(v.opacity) && v.opacity < 1) layer.opacity = Math.max(0, v.opacity);
  const symbology = parseSymbology(v.symbology);
  if (symbology) layer.symbology = symbology;
  return layer;
}

/**
 * Read a web map document, keeping only what is well formed: unknown fields, bad layers and malformed views are
 * dropped, never thrown. Null when it isn't a web map at all (no title or no layer list). A layer listed twice keeps
 * its first entry.
 */
export function parseWebMap(raw: unknown): WebMap | null {
  if (!isObj(raw)) return null;
  const title = text(raw.title, MAX_TEXT.title);
  if (!title || !Array.isArray(raw.layers)) return null;
  const seen = new Set<string>();
  const layers = raw.layers
    .map(parseLayer)
    .filter((l): l is WebMapLayer => !!l && !seen.has(l.collection) && !!seen.add(l.collection))
    .slice(0, MAX_LAYERS);
  const map: WebMap = { version: 1, title, layers };
  const summary = text(raw.summary, MAX_TEXT.summary);
  if (summary) map.summary = summary;
  const description = text(raw.description, MAX_TEXT.description);
  if (description) map.description = description;
  if (Array.isArray(raw.tags)) {
    const tags = [...new Set(raw.tags.map((t) => text(t, MAX_TEXT.tag)).filter((t): t is string => !!t))].slice(0, MAX_TEXT.tags);
    if (tags.length) map.tags = tags;
  }
  const view = parseView(raw.view);
  if (view) map.view = view;
  if (raw.basemap === null) map.basemap = null;
  else if (typeof raw.basemap === "string" && /^https?:\/\//i.test(raw.basemap)) map.basemap = raw.basemap;
  if (typeof raw.basemapId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(raw.basemapId)) map.basemapId = raw.basemapId;
  if (Array.isArray(raw.bookmarks)) {
    const bookmarks = raw.bookmarks.flatMap((b) => {
      if (!isObj(b)) return [];
      const name = text(b.name, MAX_TEXT.title);
      const bbox = parseBBox(b.bbox);
      return name && bbox ? [{ name, bbox }] : [];
    });
    if (bookmarks.length) map.bookmarks = bookmarks;
  }
  if (Array.isArray(raw.tools)) {
    map.tools = [...new Set(raw.tools.filter((t): t is ViewerTool => (VIEWER_TOOLS as readonly string[]).includes(t as string)))];
  }
  return map;
}

/**
 * Check a web map someone is about to save, for a backend or a save dialog. Returns the cleaned map, or a message fit to
 * show when it can't be saved.
 */
export function checkWebMap(raw: unknown, t: Translate = english): { map: WebMap } | { error: string } {
  let size: number;
  try {
    size = new TextEncoder().encode(JSON.stringify(raw)).length;
  } catch {
    return { error: t("webmap.unreadable") };
  }
  if (size > MAX_WEBMAP_BYTES) return { error: t("webmap.tooLarge") };
  if (isObj(raw) && !text(raw.title, MAX_TEXT.title)) return { error: t("webmap.needTitle") };
  const map = parseWebMap(raw);
  if (!map) return { error: t("webmap.notAWebMap") };
  return { map };
}

/** The empty map a viewer starts from. */
export function newWebMap(title = "Untitled map"): WebMap {
  return { version: 1, title, layers: [] };
}

/**
 * The web maps a catalog publishes: `"regolith:webmaps"` on its root catalog.json, a list of web map documents each
 * with an `id`. A catalog that only has the older `"regolith:viewer"` (opening layers, tools, bookmarks) gets that as
 * one map, id `catalog-map`, titled after the catalog, so the map it opened with stays one click away.
 */
export function catalogWebMaps(catalog: PortolanCatalog | null | undefined): WebMapRecord[] {
  if (!catalog) return [];
  const listed = catalog.raw["regolith:webmaps"];
  if (Array.isArray(listed)) {
    const seen = new Set<string>();
    return listed.flatMap((entry) => {
      if (!isObj(entry) || typeof entry.id !== "string" || !entry.id || seen.has(entry.id)) return [];
      const map = parseWebMap(entry);
      if (!map) return [];
      seen.add(entry.id);
      return [{ id: entry.id, map, source: "catalog" as const, created: text(entry.created, 40), updated: text(entry.updated, 40) }];
    });
  }
  const legacy = webMapFromViewer(catalog);
  return legacy ? [{ id: CATALOG_MAP_ID, map: legacy, source: "catalog" }] : [];
}

/** The id of the map made from a catalog's `"regolith:viewer"`. */
export const CATALOG_MAP_ID = "catalog-map";

/** A catalog's `"regolith:viewer"` as a web map, or null when it doesn't name any layers. */
export function webMapFromViewer(catalog: PortolanCatalog): WebMap | null {
  const config = viewerConfig(catalog);
  const on = config.visible ?? [];
  const offered = (config.layers ?? []).filter((id) => !on.includes(id));
  if (on.length === 0 && offered.length === 0) return null;
  const map: WebMap = {
    version: 1,
    title: `${catalog.title || "Catalog"} map`,
    layers: [...offered.map((collection) => ({ collection, visible: false })), ...on.map((collection) => ({ collection }))],
  };
  const summary = text(catalog.description, MAX_TEXT.summary);
  if (summary) map.summary = summary;
  if (config.bookmarks?.length) map.bookmarks = config.bookmarks;
  // A map viewer adds data with its own "Add data" button, so the catalog panel isn't carried over.
  if (config.tools) map.tools = config.tools.filter((t) => t !== "catalog");
  return map;
}

/** True for the collection a web map is listed as (see webMapCollection). */
export function isWebMap(collection: { raw: Record<string, unknown> } | null | undefined): boolean {
  return !!collection && isObj(collection.raw?.[WEBMAP_FIELD]);
}

/** The record behind a web map's listing, or null for a dataset. */
export function webMapOf(collection: { raw: Record<string, unknown> } | null | undefined): WebMapRecord | null {
  return isWebMap(collection) ? (collection!.raw[WEBMAP_FIELD] as WebMapRecord) : null;
}

/**
 * A web map as a collection-shaped listing, so catalogs, cards, search, featured rows and My content list it beside
 * datasets. It has no assets, so nothing tries to draw or download it; its extent is the union of its layers' extents.
 */
export function webMapCollection(record: WebMapRecord, lookup: (id: string) => PortolanCollection | undefined, baseUrl: string): PortolanCollection {
  const { map } = record;
  const boxes = map.layers.map((l) => lookup(l.collection)?.bbox).filter((b): b is BBox => !!b);
  const bbox: BBox | undefined = boxes.length
    ? [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))]
    : undefined;
  // The picture of the map's base layer: the lowest one shown. Overlays drawn over it (wind streaks, outlines,
  // labels) make poor pictures on their own.
  const thumbnail = map.layers.find((l) => l.visible !== false && lookup(l.collection)?.thumbnail);
  // A map published in the catalog carries no owner or dates of its own: it takes them from its layers, so its card
  // and Details read like a dataset's (who publishes the data, when it first appeared, when it last changed).
  const layers = map.layers.map((l) => lookup(l.collection)).filter((c): c is PortolanCollection => !!c);
  const times = (key: "created" | "updated") =>
    layers
      .map((c) => c.raw?.[key])
      .filter((t): t is string => typeof t === "string" && !Number.isNaN(Date.parse(t)))
      .sort((a, b) => Date.parse(a) - Date.parse(b));
  const created = record.created ?? times("created")[0];
  const updated = record.updated ?? times("updated").at(-1);
  const layerPublisher = layers
    .flatMap((c) => (Array.isArray(c.raw?.contacts) ? (c.raw.contacts as unknown[]) : []))
    .find((x) => isObj(x) && Array.isArray(x.roles) && x.roles.includes("publisher") && (typeof x.name === "string" || typeof x.organization === "string"));
  const contacts = record.owner?.name
    ? [{ name: record.owner.name, roles: ["publisher"], ...(record.owner.imageUrl ? { logo: { href: record.owner.imageUrl } } : {}) }]
    : layerPublisher
      ? [layerPublisher]
      : undefined;
  const licences = [...new Set(layers.map((c) => c.license).filter(Boolean))];
  // The time its layers cover together, open-ended when any of them is.
  const spans = layers.map((c) => c.temporal).filter((t): t is [string | null, string | null] => !!t);
  const starts = spans.map((t) => t[0]);
  const ends = spans.map((t) => t[1]);
  const temporal: [string | null, string | null] | undefined = spans.length
    ? [
        starts.includes(null) ? null : [...(starts as string[])].sort((x, y) => Date.parse(x) - Date.parse(y))[0]!,
        ends.includes(null) ? null : [...(ends as string[])].sort((x, y) => Date.parse(x) - Date.parse(y)).at(-1)!,
      ]
    : undefined;
  const raw: Record<string, unknown> = {
    type: "Collection",
    id: record.id,
    title: map.title,
    [WEBMAP_FIELD]: record,
    // The listing's byline and freshness, read the same way as a dataset's.
    ...(contacts ? { contacts } : {}),
    ...(created ? { created } : {}),
    ...(updated ? { updated } : {}),
    ...(licences.length === 1 ? { license: licences[0] } : {}),
  };
  return {
    id: record.id,
    title: map.title,
    description: map.summary ?? map.description,
    keywords: map.tags ?? [],
    license: licences.length === 1 ? licences[0] : undefined,
    temporal,
    url: new URL(`#webmap=${encodeURIComponent(record.id)}`, baseUrl).href,
    bbox,
    thumbnail: thumbnail ? lookup(thumbnail.collection)?.thumbnail : undefined,
    assets: [],
    styles: [],
    itemLinks: [],
    columns: [],
    path: [],
    raw,
  };
}
