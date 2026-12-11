// A collection's look on the live map as a standalone MapLibre style file, so an owner can save it to the catalog as
// a Portolan style asset (role "style"). Sources point at the collection's own files, relative to where the file is
// saved (`styles/<name>.json` beside collection.json), so the catalog stays portable.
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { renderPath } from "./render";
import { LAYER_META_KEY, namespaceFor } from "./style";
import type { PortolanCollection } from "./types";

/** The few map calls this needs (kept structural, so tests can pass a fake). */
export interface StyleSource {
  getStyle(): { sources?: Record<string, unknown>; layers?: LayerSpecification[] } | undefined;
}

/** `href` relative to the folder `fromDir` (an absolute URL ending in "/"), or `href` itself on another host. */
export function relativeTo(href: string, fromDir: string): string {
  let a: URL, b: URL;
  try {
    a = new URL(href);
    b = new URL(fromDir);
  } catch {
    return href;
  }
  if (a.origin !== b.origin) return href;
  const from = b.pathname.split("/").slice(0, -1);
  const to = a.pathname.split("/");
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  return `${"../".repeat(from.length - i)}${to.slice(i).join("/")}${a.search}`;
}

/** A file name from a style's title: "By population" → "by-population". */
export function styleSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "style"
  );
}

/**
 * The collection's layers as the map draws them now (with any symbology applied) as a MapLibre style, for a vector
 * collection drawn from PMTiles or GeoParquet. Undefined for anything else (rasters, time series), whose look the
 * symbology alone carries.
 */
export function styleFromMap(map: StyleSource, collection: PortolanCollection, title: string): StyleSpecification | undefined {
  const path = renderPath(collection);
  if (path.kind !== "pmtiles" && path.kind !== "geoparquet") return undefined;
  const live = map.getStyle();
  if (!live?.layers) return undefined;
  const ns = `${namespaceFor(collection.id)}/`;
  const mine = live.layers.filter((l) => (l as { metadata?: Record<string, unknown> }).metadata?.[LAYER_META_KEY] === collection.id && l.type !== "background");
  if (!mine.length) return undefined;
  const styleDir = new URL("styles/", collection.url).href;
  const dataHref = relativeTo(path.asset.href, styleDir);
  const sources: StyleSpecification["sources"] = {};
  const sourceIds = new Map<string, string>();
  for (const l of mine) {
    const src = (l as { source?: string }).source;
    if (!src || sourceIds.has(src)) continue;
    const id = src.startsWith(ns) ? src.slice(ns.length) : src;
    sourceIds.set(src, id);
    // GeoParquet is read by the client into a GeoJSON source; the file says where the data is, not the data itself.
    sources[id] =
      path.kind === "pmtiles"
        ? { type: "vector", url: `pmtiles://${dataHref}` }
        : ({ type: "geojson", url: dataHref } as unknown as StyleSpecification["sources"][string]);
  }
  const layers = mine.map((l) => {
    const copy = JSON.parse(JSON.stringify(l)) as LayerSpecification & { source?: string; metadata?: Record<string, unknown> };
    copy.id = copy.id.startsWith(ns) ? copy.id.slice(ns.length) : copy.id;
    if (copy.source) copy.source = sourceIds.get(copy.source) ?? copy.source;
    if (copy.metadata) {
      delete copy.metadata[LAYER_META_KEY];
      if (!Object.keys(copy.metadata).length) delete copy.metadata;
    }
    // Opacity and visibility belong to the person viewing, not the style.
    delete (copy as { layout?: Record<string, unknown> }).layout?.visibility;
    return copy as LayerSpecification;
  });
  return { version: 8, name: title, sources, layers };
}
