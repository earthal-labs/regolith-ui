/** Shapes the library works with. Raw STAC JSON is kept on `raw` for anything not modelled here. */
import type { CrsDefinition } from "./crs";

export type BBox = [west: number, south: number, east: number, north: number];

export interface StacLink {
  rel: string;
  href: string;
  type?: string;
  title?: string;
  [key: string]: unknown;
}

export interface StacAsset {
  href: string;
  type?: string;
  title?: string;
  description?: string;
  roles?: string[];
  [key: string]: unknown;
}

/** A classification class (STAC classification extension), used for raster legends. */
export interface ClassificationClass {
  value: number;
  name?: string;
  title?: string;
  description?: string;
  color_hint?: string;
}

export interface PortolanAsset {
  key: string;
  /** Absolute URL, resolved against the collection or item it came from. */
  href: string;
  type?: string;
  title?: string;
  description?: string;
  roles: string[];
  /** Bytes, from the file extension's `file:size`, when published. */
  size?: number;
  /** `proj:code`, e.g. `EPSG:3857`. */
  projCode?: string;
  classes?: ClassificationClass[];
  raw: StacAsset;
}

export interface PortolanStyleRef {
  key: string;
  href: string;
  title: string;
  isDefault: boolean;
}

export interface TableColumn {
  name: string;
  /** Short human label, e.g. "Solar output" (a common STAC field on table columns). Shown instead of `name` when set. */
  title?: string;
  type?: string;
  description?: string;
  /** Unit of the values, e.g. "°C" or "mm", when the catalog gives one (not part of the STAC table extension). */
  unit?: string;
}

/** A language a catalog or collection is in, from the STAC Language extension. */
export interface CatalogLanguage {
  /** RFC 5646 tag, e.g. `de` or `fr-CH`. */
  code: string;
  /** The language's name in itself, e.g. `Deutsch`. */
  name?: string;
  /** `rtl` for a right-to-left language. */
  dir?: "ltr" | "rtl";
}

export interface PortolanCollection {
  /** STAC id, e.g. `boundaries/us-counties`. Unique within a catalog. */
  id: string;
  title: string;
  description?: string;
  license?: string;
  keywords: string[];
  /** URL of collection.json. */
  url: string;
  bbox?: BBox;
  /** ISO strings; `null` means open-ended. */
  temporal?: [start: string | null, end: string | null];
  thumbnail?: string;
  /**
   * An animated thumbnail (an asset with roles `thumbnail` and `animated`: a GIF, animated WebP or PNG). Cards play it
   * unless the person asks for reduced motion, and show `thumbnail` then.
   */
  animatedThumbnail?: string;
  assets: PortolanAsset[];
  styles: PortolanStyleRef[];
  /** Absolute URLs of child item JSON files. */
  itemLinks: string[];
  columns: TableColumn[];
  /** Titles of the catalogs above this collection, outermost first (root excluded). */
  path: string[];
  /** The language its text is in, when the catalog says (STAC Language extension). */
  language?: CatalogLanguage;
  raw: Record<string, unknown>;
}

export interface PortolanCatalog {
  id: string;
  title: string;
  description?: string;
  url: string;
  catalogs: PortolanCatalog[];
  collections: PortolanCollection[];
  /** The language its text is in, when the catalog says (STAC Language extension). */
  language?: CatalogLanguage;
  /**
   * On the root: every language the catalog offers anywhere in its tree (each object's own language and its
   * translations), for a language menu. Empty or absent for a catalog in one language.
   */
  languages?: CatalogLanguage[];
  raw: Record<string, unknown>;
}

export interface PortolanItem {
  id: string;
  title?: string;
  url: string;
  bbox?: BBox;
  /** Start of the item's time, from `datetime` or `start_datetime`. */
  start?: string;
  end?: string;
  assets: PortolanAsset[];
  raw: Record<string, unknown>;
}

/** How a collection can be drawn, decided by inspection as the Portolan spec says. */
export type RenderPath =
  | { kind: "pmtiles"; asset: PortolanAsset }
  /**
   * A Cloud Optimized GeoTIFF. With `crs` it is in another projection and is warped to Web Mercator in the browser
   * (one image read from an overview, so less detail than the file has); without, it is Web Mercator and drawn by tile.
   */
  | { kind: "cog"; asset: PortolanAsset; crs?: CrsDefinition }
  | { kind: "geoparquet"; asset: PortolanAsset }
  /** Nothing drawable on the collection itself, but it has items: drawn from them (a time series, one step at a time). */
  | { kind: "items" }
  /** A table whose `regolith:join` colours another collection's PMTiles (`tilesFrom`). */
  | { kind: "join"; tilesFrom: string }
  | {
      kind: "none";
      /** Why, in English. Show `code` through the translate function instead where the interface may be translated. */
      reason: string;
      code?: RenderReason;
      values?: Record<string, string | number>;
    };

/**
 * Message keys for why a collection can't be drawn. `render.projectionMissing` is never in a `RenderPath`: it is known
 * only once the file has been read (see `unlistedRaster`).
 */
export type RenderReason =
  "render.tooLarge" | "render.joinMissing" | "render.joinNoTiles" | "render.projection" | "render.projectionMissing" | "render.noGeometry" | "render.nothing";

/** A column's label for people: its `title`, else its name. */
export function columnLabel(column: Pick<TableColumn, "name" | "title"> | undefined, fallback = ""): string {
  return column?.title?.trim() || column?.name || fallback;
}
