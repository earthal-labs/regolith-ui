import { joinFromCollection } from "./table";
import type { BBox, PortolanAsset, PortolanCollection, RenderPath, RenderReason } from "./types";
import { english } from "../i18n/core";
import { assetCrs, listsProjection } from "./crs";

export const isPMTiles = (a: PortolanAsset) => a.type === "application/vnd.pmtiles" || /\.pmtiles(\?|#|$)/i.test(a.href);

export const isCOG = (a: PortolanAsset) => (a.type?.includes("image/tiff") ?? false) || /\.tiff?(\?|#|$)/i.test(a.href);

export const isGeoParquet = (a: PortolanAsset) =>
  a.type === "application/vnd.apache.parquet" || a.type === "application/x-parquet" || /\.(geo)?parquet(\?|#|$)/i.test(a.href);

/**
 * Largest GeoParquet file (bytes) the map reads whole when a collection has no PMTiles: 25 MB, the same limit as the
 * data table's whole-file read. Larger vector data draws from PMTiles, which load only the tiles in view.
 */
export const MAX_DRAW_BYTES = 25_000_000;

/** COGs draw tile by tile when they are already Web Mercator; others are warped as one image (see `assetCrs`). */
export const isWebMercator = (a: PortolanAsset) => !a.projCode || /^EPSG:(3857|900913|3785)$/i.test(a.projCode);

/**
 * The COG a path draws as Web Mercator only because the catalog lists no projection for it. Whether that is right is
 * in the file itself: `readTiffProjection` reads it, and a file in another projection can't be drawn.
 */
export function unlistedRaster(path: RenderPath | null | undefined): PortolanAsset | undefined {
  return path?.kind === "cog" && !path.crs && !listsProjection(path.asset) ? path.asset : undefined;
}

/** Whether the collection's table columns (STAC table extension) include geometry. */
const collectionHasGeometry = (c: Pick<PortolanCollection, "columns" | "raw">) =>
  c.columns.some((col) => col.type?.startsWith("geometry")) || "table:primary_geometry" in c.raw;

/** Why a collection can't be drawn, as a message key (with its values) and in English. */
function none(code: RenderReason, values?: Record<string, string | number>): RenderPath {
  return { kind: "none", code, values, reason: english(code, values) };
}

/**
 * Decide how to draw a collection, by inspection as the Portolan spec describes:
 * use a `visual` asset if present, otherwise render from source. Pass `getCollection` so a `regolith:join` is checked
 * against the collection whose tiles it colours.
 */
export function renderPath(collection: PortolanCollection, getCollection?: (id: string) => PortolanCollection | undefined): RenderPath {
  const visual = collection.assets.filter((a) => a.roles.includes("visual"));
  const data = collection.assets.filter((a) => a.roles.includes("data"));

  const pmtiles = visual.find(isPMTiles) ?? data.find(isPMTiles);
  if (pmtiles) return { kind: "pmtiles", asset: pmtiles };

  const cogs = [...visual, ...data].filter(isCOG);
  const drawable = cogs.find(isWebMercator);
  if (drawable) return { kind: "cog", asset: drawable };
  for (const asset of cogs) {
    const crs = assetCrs(asset);
    if (crs) return { kind: "cog", asset, crs };
  }

  const hasGeometry = collectionHasGeometry(collection);
  const parquet = data.find(isGeoParquet);
  if (parquet && hasGeometry) {
    // Without PMTiles the map reads the whole file; past the limit that would mean downloading hundreds of MB.
    if (parquet.size && parquet.size > MAX_DRAW_BYTES) return none("render.tooLarge", { size: Math.round(parquet.size / 1e6) });
    return { kind: "geoparquet", asset: parquet };
  }

  // A table joined to another collection's tiles draws through them. With a lookup, check the target can be drawn.
  const join = joinFromCollection(collection);
  if (join && join.tilesFrom !== collection.id) {
    if (!getCollection) return { kind: "join", tilesFrom: join.tilesFrom };
    const target = getCollection(join.tilesFrom);
    if (!target) return none("render.joinMissing", { id: join.tilesFrom });
    if (renderPath(target).kind === "pmtiles") return { kind: "join", tilesFrom: join.tilesFrom };
    return none("render.joinNoTiles", { id: join.tilesFrom });
  }

  // Portolan CLI puts a raster time series' files on its items only.
  if (collection.itemLinks?.length > 0) return { kind: "items" };
  if (cogs.length > 0) {
    return none("render.projection", { crs: cogs[0]!.projCode ?? "" });
  }
  if (parquet && !hasGeometry) return none("render.noGeometry");
  return none("render.nothing");
}

/** Assets someone would download: everything except thumbnails, styles and metadata. */
export function downloadableAssets(collection: { assets: PortolanAsset[] }): PortolanAsset[] {
  return collection.assets.filter((a) => !a.roles.some((r) => r === "thumbnail" || r === "style" || r === "metadata"));
}

export function bboxIntersects(a: BBox, b: BBox): boolean {
  // Treat antimeridian-crossing boxes (west > east) as covering everything in longitude.
  const lonOverlap = a[0] > a[2] || b[0] > b[2] || (a[0] <= b[2] && b[0] <= a[2]);
  return lonOverlap && a[1] <= b[3] && b[1] <= a[3];
}

export function formatBytes(bytes: number | undefined): string | undefined {
  if (bytes === undefined) return undefined;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

/**
 * A short format label for an asset: GeoParquet, PMTiles, COG, Shapefile (zip), and so on. Pass the asset's collection
 * to tell a plain Parquet table (a `regolith:join` table, or a collection without geometry columns) from GeoParquet.
 */
export function formatLabel(a: PortolanAsset, collection?: Pick<PortolanCollection, "columns" | "raw">): string {
  if (isPMTiles(a)) return "PMTiles";
  if (isCOG(a)) return a.type?.includes("cloud-optimized") ? "COG" : "GeoTIFF";
  if (isGeoParquet(a)) {
    if (a.roles.includes("collection-mirror")) return "STAC GeoParquet";
    if (collection && !/\.geoparquet(\?|#|$)/i.test(a.href)) {
      const raw = collection.raw["regolith:join"];
      const joinAsset = ((Array.isArray(raw) ? raw[0] : raw) as { asset?: unknown } | undefined)?.asset;
      if (joinAsset === a.key || !collectionHasGeometry(collection)) return "Parquet";
    }
    return "GeoParquet";
  }
  const type = a.type?.toLowerCase() ?? "";
  const href = a.href.toLowerCase().split(/[?#]/)[0]!;
  if (type.includes("geopackage") || href.endsWith(".gpkg")) return "GeoPackage";
  if (type.includes("flatgeobuf") || href.endsWith(".fgb")) return "FlatGeobuf";
  if (type.includes("geo+json") || href.endsWith(".geojson")) return "GeoJSON";
  if (type.includes("shapefile") || (href.endsWith(".zip") && /shp|shape/.test(href + (a.title ?? "").toLowerCase()))) return "Shapefile (zip)";
  if (type === "application/zip" || href.endsWith(".zip")) return "ZIP";
  if (type.includes("json")) return "JSON";
  if (type.includes("csv") || href.endsWith(".csv")) return "CSV";
  if (type.includes("tiff") || href.endsWith(".tif") || href.endsWith(".tiff")) return "GeoTIFF";
  if (type.includes("markdown") || href.endsWith(".md")) return "Markdown";
  const sub = type.split(";")[0]?.split("/")[1];
  return sub ? sub.toUpperCase() : "File";
}
