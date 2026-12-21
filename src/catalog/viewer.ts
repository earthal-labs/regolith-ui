import { cleanBasemapSettings, type BasemapSettings } from "./basemaps";
import { unionBBox } from "./geo";
import { flattenCollections } from "./load";
import { cleanSiteContent, type SiteContent } from "./siteContent";
import type { BBox, PortolanCatalog } from "./types";

/** The tool panels a catalog can ask the explorer for, by id. */
export const VIEWER_TOOLS = ["catalog", "legend", "layers", "details", "filter", "downloads", "bookmarks", "basemap", "measure"] as const;
export type ViewerTool = (typeof VIEWER_TOOLS)[number];

export interface ViewerBookmark {
  name: string;
  bbox: BBox;
}

/**
 * Where maps open: a centre and zoom, a box to fit, or one of the catalog's bookmarks by name. A bookmark wins over a
 * box, and a box over a centre.
 */
export interface StartView {
  /** [longitude, latitude]. Used with `zoom`. */
  center?: [number, number];
  /** The zoom to open at, with `center`. Default 3. */
  zoom?: number;
  /** West, south, east, north: the map fits this box. */
  bbox?: BBox;
  /** The name of a bookmark in `"regolith:viewer".bookmarks`: the map opens on its box. */
  bookmark?: string;
}

/**
 * A start view worked out: a box to fit, or a centre and zoom. `maxZoom` is the closest the fit may come, set for a box
 * that may be as small as one point (the area of the catalog's own data).
 */
export type ResolvedStartView =
  { bbox: BBox; maxZoom?: number; center?: undefined; zoom?: undefined } | { center: [number, number]; zoom: number; bbox?: undefined; maxZoom?: undefined };

/**
 * How a catalog asks to be opened, from `"regolith:viewer"` on its root catalog.json. Every field is optional; a
 * template's props win over it. Unknown tool ids, malformed bookmarks and non-string ids are dropped, never thrown.
 */
export interface ViewerConfig {
  /** Collection ids on the map at start. */
  visible?: string[];
  /** Collection ids people can switch on and off in the layer list (for apps without the Data panel). */
  layers?: string[];
  /** Tool panels in the action bar, in this order. Leave out "catalog" to hide the Data panel. */
  tools?: ViewerTool[];
  /** What the Share tool offers: `export` (the map as an image) and `share` (a link to this view). Both default to true. */
  header?: { export?: boolean; share?: boolean };
  /** Fixed places in the Bookmarks panel. */
  bookmarks?: ViewerBookmark[];
  /** Where maps open. Default: the area of the catalog's data (`catalogStartView`). The area set on Organization > Site wins. */
  view?: StartView;
  /** Basemaps for a site with no backend: its own, the default, and whether public ones are allowed. */
  basemaps?: BasemapSettings;
  /** Site settings for a site with no backend: name, logo, language, Home, featured datasets, footer, banner, map defaults. */
  site?: SiteContent;
}

const strings = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : undefined);

function bbox(v: unknown): BBox | undefined {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === "number" && Number.isFinite(n))) return undefined;
  const [w, s, e, n] = v as BBox;
  return s <= n ? [w, s, e, n] : undefined;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Read a start view from untrusted JSON, keeping only well-formed parts. Undefined when nothing usable is left. */
export function cleanStartView(input: unknown): StartView | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const v = input as Record<string, unknown>;
  const out: StartView = {};
  if (Array.isArray(v.center) && v.center.length === 2 && finite(v.center[0]) && finite(v.center[1]) && Math.abs(v.center[1]) <= 90)
    out.center = [v.center[0], v.center[1]];
  if (finite(v.zoom)) out.zoom = Math.min(24, Math.max(0, v.zoom));
  const box = bbox(v.bbox);
  if (box) out.bbox = box;
  if (typeof v.bookmark === "string" && v.bookmark.trim()) out.bookmark = v.bookmark.trim();
  return out.center || out.bbox || out.bookmark ? out : undefined;
}

/**
 * Work out a start view: the named bookmark's box when it exists, else the view's own box, else its centre and zoom.
 * Undefined when the view names nothing usable (an unknown bookmark and no fallback).
 */
export function resolveStartView(view: StartView | undefined, bookmarks: ViewerBookmark[] = []): ResolvedStartView | undefined {
  if (!view) return undefined;
  const wanted = view.bookmark?.trim().toLowerCase();
  const marked = wanted ? bookmarks.find((b) => b.name.trim().toLowerCase() === wanted) : undefined;
  if (marked) return { bbox: marked.bbox };
  if (view.bbox) return { bbox: view.bbox };
  return view.center ? { center: view.center, zoom: view.zoom ?? 3 } : undefined;
}

/** Degrees of longitude from which a dataset reaches at least halfway round the world. */
const WORLD_WIDE = 180;
/** The closest a map comes when it opens on the catalog's own data: a catalog of one point opens on its surroundings. */
const DATA_MAX_ZOOM = 14;

/**
 * Where maps open on a catalog when nothing says where: the box around its datasets' extents, at any depth. A dataset
 * that reaches halfway round the world or more only counts when no dataset is smaller: it is in view wherever a map
 * opens, and would pull every catalog that holds one out to the whole world. Undefined for a catalog with no dataset
 * that says where it is.
 */
export function catalogStartView(catalog: PortolanCatalog): ResolvedStartView | undefined {
  const boxes = flattenCollections(catalog).map((c) => c.bbox);
  const regional = boxes.filter((b) => b && b[0] <= b[2] && b[2] - b[0] < WORLD_WIDE);
  const bbox = unionBBox(regional) ?? unionBBox(boxes);
  return bbox ? { bbox, maxZoom: DATA_MAX_ZOOM } : undefined;
}

/** Read and clean `"regolith:viewer"` from a catalog (or any STAC JSON object). Returns {} when it's absent. */
export function viewerConfig(source: PortolanCatalog | Record<string, unknown> | null | undefined): ViewerConfig {
  const raw =
    source && "raw" in source && typeof source.raw === "object" ? (source.raw as Record<string, unknown>) : (source as Record<string, unknown> | null);
  const v = raw?.["regolith:viewer"];
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const json = v as Record<string, unknown>;
  const config: ViewerConfig = {};
  const visible = strings(json.visible);
  if (visible) config.visible = visible;
  const layers = strings(json.layers);
  if (layers) config.layers = layers;
  const tools = strings(json.tools);
  if (tools) config.tools = [...new Set(tools.filter((t): t is ViewerTool => (VIEWER_TOOLS as readonly string[]).includes(t)))];
  if (json.header && typeof json.header === "object") {
    const h = json.header as Record<string, unknown>;
    config.header = {};
    if (typeof h.export === "boolean") config.header.export = h.export;
    if (typeof h.share === "boolean") config.header.share = h.share;
  }
  if (Array.isArray(json.bookmarks)) {
    config.bookmarks = json.bookmarks.flatMap((b) => {
      if (!b || typeof b !== "object") return [];
      const { name, bbox: box } = b as Record<string, unknown>;
      const parsed = bbox(box);
      return typeof name === "string" && name && parsed ? [{ name, bbox: parsed }] : [];
    });
  }
  const view = cleanStartView(json.view);
  if (view) config.view = view;
  const basemaps = cleanBasemapSettings(json.basemaps);
  if (basemaps) config.basemaps = basemaps;
  const site = cleanSiteContent(json.site);
  if (site) config.site = site;
  return config;
}
