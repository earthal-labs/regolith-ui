// A basemap from one PMTiles file in the OpenStreetMap-based basemap schema, drawn with the open-source
// @protomaps/basemaps layer set. That package loads only when such a basemap is shown.
import type { StyleSpecification } from "maplibre-gl";
import type { BasemapSpec, PmtilesFlavor } from "./basemaps";

/** Fonts and icons published with the layer set. Used only while online basemaps are allowed. */
export const PUBLIC_BASEMAP_ASSETS = "https://protomaps.github.io/basemaps-assets";

const OSM_CREDIT = '<a href="https://openstreetmap.org/copyright">© OpenStreetMap</a>';

export interface PmtilesStyleOptions {
  /** Label language (an RFC 5646 tag). Default "en". */
  lang?: string;
  /** Use the public fonts and icons when the basemap names none. Default true. */
  allowOnline?: boolean;
  /** Resolve a relative URL (an uploaded file) against this. Default: the page. */
  base?: string;
}

const absolute = (url: string, base?: string) => {
  try {
    return new URL(url, base ?? (typeof location === "undefined" ? undefined : location.href)).href;
  } catch {
    return url;
  }
};

/** The style for a PMTiles basemap. Without fonts (none given and online off), the map has no labels. */
export async function pmtilesBasemapStyle(
  spec: Pick<BasemapSpec, "url" | "flavor" | "attribution" | "glyphs" | "sprite">,
  options: PmtilesStyleOptions = {},
): Promise<StyleSpecification> {
  const { layers, namedFlavor } = await import("@protomaps/basemaps");
  const flavor: PmtilesFlavor = spec.flavor ?? "light";
  const online = options.allowOnline ?? true;
  const lang = (options.lang ?? "en").split("-")[0]!.toLowerCase();
  const glyphs = spec.glyphs ? absolute(spec.glyphs, options.base) : online ? `${PUBLIC_BASEMAP_ASSETS}/fonts/{fontstack}/{range}.pbf` : undefined;
  const sprite = spec.sprite ? absolute(spec.sprite, options.base) : online ? `${PUBLIC_BASEMAP_ASSETS}/sprites/v4/${flavor}` : undefined;
  const url = spec.url.replace(/^pmtiles:\/\//i, "");
  const all = layers("basemap", namedFlavor(flavor), { lang });
  return {
    version: 8,
    ...(glyphs ? { glyphs } : {}),
    ...(sprite ? { sprite } : {}),
    sources: { basemap: { type: "vector", url: `pmtiles://${absolute(url, options.base)}`, attribution: spec.attribution ?? OSM_CREDIT } },
    // Labels need fonts; icons need the sprite.
    layers: glyphs ? all : all.filter((l) => l.type !== "symbol"),
  } as StyleSpecification;
}
