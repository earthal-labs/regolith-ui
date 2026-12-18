// Basemaps described as data: what an organization keeps in its site settings, what a catalog's "regolith:viewer"
// carries, and what a static site passes in props. No React and no MapLibre code here, only types from it.
import type { StyleSpecification } from "maplibre-gl";

/** What a basemap URL points at. */
export type BasemapKind = "style" | "tiles" | "pmtiles";

/** The looks a basemap made from one PMTiles file can take. */
export const PMTILES_FLAVORS = ["light", "dark", "white", "grayscale", "black"] as const;
export type PmtilesFlavor = (typeof PMTILES_FLAVORS)[number];

/**
 * One basemap as plain JSON. `url` is a MapLibre style (`.json`), raster tiles (`{z}/{x}/{y}` or a WMTS REST template
 * with `{TileMatrix}/{TileRow}/{TileCol}`), or a basemap PMTiles file in the OpenStreetMap-based schema most basemap
 * extracts use. `kind` is worked out from the URL when left out.
 */
export interface BasemapSpec {
  /** Stable id, used for the default and in saved maps. Letters, digits, `-` and `_`. */
  id: string;
  /** Name shown in the basemap list. */
  title: string;
  url: string;
  kind?: BasemapKind;
  /** For a PMTiles basemap: its look. Default "light". */
  flavor?: PmtilesFlavor;
  /** Credit shown on the map. Raster tiles and PMTiles basemaps need one; a style carries its own. */
  attribution?: string;
  /** For a PMTiles basemap: where its fonts are (a `{fontstack}/{range}.pbf` template). Without it the map has no labels when online basemaps are off. */
  glyphs?: string;
  /** For a PMTiles basemap: its icon sprite, without extension. */
  sprite?: string;
}

/** The app-wide basemap setting: which basemaps there are, which one maps open on, and whether outside services may be used. */
export interface BasemapSettings {
  /** The organization's own basemaps, offered before the built-in public ones. */
  basemaps?: BasemapSpec[];
  /** Id of the basemap maps open on. Default: the first one offered. */
  default?: string;
  /** Offer the built-in public basemaps and let maps reach outside basemap services. Default true. */
  allowOnline?: boolean;
}

/** What a URL points at, from its shape. */
export function basemapKind(url: string): BasemapKind {
  const path = url.split(/[?#]/)[0] ?? url;
  if (/^pmtiles:\/\//i.test(url) || /\.pmtiles$/i.test(path)) return "pmtiles";
  if (/\{z\}|\{TileMatrix\}/i.test(url)) return "tiles";
  return "style";
}

/** A tile URL template MapLibre reads: WMTS REST placeholders become `{z}`, `{y}` and `{x}`. */
export function tileTemplate(url: string): string {
  return url
    .replace(/\{TileMatrix\}/gi, "{z}")
    .replace(/\{TileRow\}/gi, "{y}")
    .replace(/\{TileCol\}/gi, "{x}");
}

/** A style for raster tiles: one source, one layer. */
export function rasterTilesStyle(spec: Pick<BasemapSpec, "url" | "attribution">): StyleSpecification {
  return {
    version: 8,
    sources: { basemap: { type: "raster", tiles: [tileTemplate(spec.url)], tileSize: 256, ...(spec.attribution ? { attribution: spec.attribution } : {}) } },
    layers: [{ id: "basemap", type: "raster", source: "basemap" }],
  };
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** An address a basemap may use: https anywhere, or a path on this site (an uploaded file). */
export function basemapUrlOk(url: string): boolean {
  return /^https:\/\/[^\s]+$/i.test(url) || /^\/(?!\/)[^\s]*$/.test(url);
}

/** Why a basemap can't be used, in plain words, or undefined when it's fine. */
export function basemapSpecProblem(spec: Partial<BasemapSpec>): "id" | "title" | "url" | "kind" | undefined {
  if (typeof spec.id !== "string" || !ID_RE.test(spec.id)) return "id";
  if (typeof spec.title !== "string" || !spec.title.trim() || spec.title.length > 100) return "title";
  if (typeof spec.url !== "string" || spec.url.length > 2000 || !basemapUrlOk(spec.url)) return "url";
  if (spec.kind !== undefined && !["style", "tiles", "pmtiles"].includes(spec.kind)) return "kind";
  return undefined;
}

/** An id made from a title, for basemaps listed without one. */
function slugId(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/** Keep only well-formed basemaps, first of each id, with known fields. Never throws. */
export function cleanBasemapSpecs(input: unknown): BasemapSpec[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: BasemapSpec[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const s = raw as Record<string, unknown>;
    const title = typeof s.title === "string" ? s.title.trim() : "";
    // The Portolan browser's shape works too: `{ title, url }`, or `{ title, raster: true, tiles: [...] }`, with no id.
    const tiles = Array.isArray(s.tiles) && typeof s.tiles[0] === "string" ? s.tiles[0].trim() : "";
    const id = s.id === undefined ? slugId(title) : String(s.id);
    const spec: BasemapSpec = { id, title, url: typeof s.url === "string" ? s.url.trim() : tiles };
    if (s.kind === "style" || s.kind === "tiles" || s.kind === "pmtiles") spec.kind = s.kind;
    else if (!s.url && tiles) spec.kind = "tiles";
    if (typeof s.flavor === "string" && (PMTILES_FLAVORS as readonly string[]).includes(s.flavor)) spec.flavor = s.flavor as PmtilesFlavor;
    for (const k of ["attribution", "glyphs", "sprite"] as const) {
      const v = s[k];
      if (typeof v === "string" && v.trim() && v.length <= 2000) spec[k] = v.trim();
    }
    if ((spec.glyphs && !basemapUrlOk(spec.glyphs)) || (spec.sprite && !basemapUrlOk(spec.sprite))) continue;
    if (basemapSpecProblem(spec) || seen.has(spec.id)) continue;
    seen.add(spec.id);
    out.push(spec);
  }
  return out;
}

/** Read and clean a basemap setting (site settings, `"regolith:viewer".basemaps`). Returns undefined when absent. */
export function cleanBasemapSettings(input: unknown): BasemapSettings | undefined {
  // A bare list is shorthand for `{ basemaps: [...] }`.
  if (Array.isArray(input)) return { basemaps: cleanBasemapSpecs(input) };
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const out: BasemapSettings = {};
  if (raw.basemaps !== undefined) out.basemaps = cleanBasemapSpecs(raw.basemaps);
  if (typeof raw.default === "string" && ID_RE.test(raw.default)) out.default = raw.default;
  if (typeof raw.allowOnline === "boolean") out.allowOnline = raw.allowOnline;
  return out;
}

/** An absolute URL's origin, resolved against `base`; undefined for anything that isn't http(s). */
export function originOf(url: string, base?: string): string | undefined {
  try {
    const u = new URL(url.replace(/^pmtiles:\/\//i, ""), base);
    return /^https?:$/.test(u.protocol) ? u.origin : undefined;
  } catch {
    return undefined;
  }
}

/** Map requests that only a basemap makes. A data layer's own tiles and files go through other routes. */
export const BASEMAP_RESOURCES = new Set(["Style", "Source", "Tile", "Glyphs", "SpriteImage", "SpriteJSON"]);

/**
 * Whether a basemap request may go out when online basemaps are off: only to this site, the catalog's host and the
 * hosts of the organization's own basemaps. Everything else is answered empty, so nothing reaches an outside service.
 */
export function basemapRequestAllowed(url: string, resourceType: string | undefined, allowedOrigins: ReadonlySet<string>, base?: string): boolean {
  if (!resourceType || !BASEMAP_RESOURCES.has(resourceType)) return true;
  if (/^(data|blob):/i.test(url)) return true;
  const origin = originOf(url, base);
  return origin === undefined ? !/^[a-z][a-z0-9+.-]*:/i.test(url) : allowedOrigins.has(origin);
}

/**
 * The hosts a map style loads from: its sources (and, one level down, the tiles of any TileJSON they point to), fonts
 * and icons. A style the organization lists may keep its tiles on other hosts than the style itself; with online
 * basemaps off, these count as part of that basemap. Unreadable parts are skipped.
 */
export async function styleOrigins(styleUrl: string, fetchFn: typeof fetch = fetch): Promise<string[]> {
  const json = async (url: string): Promise<Record<string, unknown> | null> => {
    try {
      const r = await fetchFn(url);
      return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };
  const style = await json(styleUrl);
  if (!style) return [];
  const out = new Set<string>();
  const add = (u: unknown, base: string) => {
    const o = typeof u === "string" ? originOf(u.replace(/\{[^}]*\}/g, "0"), base) : undefined;
    if (o) out.add(o);
  };
  const sprite = style.sprite;
  for (const s of Array.isArray(sprite) ? sprite : [sprite]) add(s && typeof s === "object" ? (s as { url?: unknown }).url : s, styleUrl);
  add(style.glyphs, styleUrl);
  const tileJsons: string[] = [];
  for (const src of Object.values((style.sources ?? {}) as Record<string, { url?: unknown; tiles?: unknown }>)) {
    if (!src || typeof src !== "object") continue;
    if (Array.isArray(src.tiles)) src.tiles.forEach((t) => add(t, styleUrl));
    if (typeof src.url === "string" && !/^pmtiles:/i.test(src.url)) {
      add(src.url, styleUrl);
      try {
        tileJsons.push(new URL(src.url, styleUrl).href);
      } catch {
        // Not a URL: nothing to follow.
      }
    } else if (typeof src.url === "string") add(src.url, styleUrl);
  }
  const followed = await Promise.all(tileJsons.slice(0, 20).map(async (u) => ({ u, j: await json(u) })));
  for (const { u, j } of followed) if (j && Array.isArray(j.tiles)) j.tiles.forEach((t) => add(t, u));
  return [...out];
}

/** Origins the organization's own basemaps use (their files, fonts and icons). */
export function basemapOrigins(specs: readonly BasemapSpec[], base?: string): string[] {
  return [...new Set(specs.flatMap((s) => [s.url, s.glyphs, s.sprite].flatMap((u) => (u ? [originOf(u, base)] : [])).filter((o): o is string => !!o)))];
}
