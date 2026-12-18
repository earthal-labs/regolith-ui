import { cleanBasemapSettings, type BasemapSettings } from "./basemaps";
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
  /** Header buttons. Both default to true. */
  header?: { export?: boolean; share?: boolean };
  /** Fixed places in the Bookmarks panel. */
  bookmarks?: ViewerBookmark[];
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
  const basemaps = cleanBasemapSettings(json.basemaps);
  if (basemaps) config.basemaps = basemaps;
  const site = cleanSiteContent(json.site);
  if (site) config.site = site;
  return config;
}
