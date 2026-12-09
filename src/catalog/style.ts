import type { LayerSpecification, SourceSpecification, StyleSpecification } from "maplibre-gl";
import { resolveSourceUrl } from "./url";

/** A style ready to add to a live map: ids are namespaced so several collections can share one map. */
export interface PreparedStyle {
  sources: Record<string, SourceSpecification>;
  /** GeoParquet sources: the source id (already in `sources` as empty GeoJSON) and the file to read. */
  parquetSources: { id: string; url: string }[];
  layers: LayerSpecification[];
  name?: string;
}

export const LAYER_META_KEY = "regolith:collection";
/** Layer metadata key holding the RasterRamp a COG layer is coloured with, for the legend. */
export const RAMP_META_KEY = "regolith:ramp";
/** Layer metadata key with a heading for that ramp's legend section, when it isn't the layer's own value (wind streaks coloured by temperature, say). */
export const RAMP_TITLE_META_KEY = "regolith:ramp-title";

/** Namespace for a collection's sources and layers on the map. */
export function namespaceFor(collectionId: string): string {
  return `regolith:${collectionId}`;
}

/**
 * Turn a collection's MapLibre style file into sources and layers for a shared map:
 * resolve relative URLs against the style's own URL, prefix ids, tag each layer with its collection,
 * and turn `.parquet` sources into GeoJSON sources the GeoParquet loader fills.
 */
export function prepareStyle(style: StyleSpecification, styleUrl: string, collectionId: string): PreparedStyle {
  const ns = namespaceFor(collectionId);
  const sources: Record<string, SourceSpecification> = {};
  const parquetSources: { id: string; url: string }[] = [];

  for (const [id, source] of Object.entries(style.sources ?? {})) {
    const newId = `${ns}/${id}`;
    const s = { ...(source as unknown as Record<string, unknown>) };
    if (typeof s.url === "string") {
      const url = resolveSourceUrl(s.url, styleUrl);
      if (/\.(geo)?parquet(\?|#|$)/i.test(url)) {
        parquetSources.push({ id: newId, url });
        sources[newId] = { type: "geojson", data: { type: "FeatureCollection", features: [] } };
        continue;
      }
      s.url = url;
    }
    if (Array.isArray(s.tiles)) s.tiles = (s.tiles as string[]).map((t) => resolveSourceUrl(t, styleUrl));
    if (typeof s.data === "string") s.data = resolveSourceUrl(s.data, styleUrl);
    sources[newId] = s as unknown as SourceSpecification;
  }

  const layers = (style.layers ?? [])
    .filter((layer) => layer.type !== "background")
    .map((layer) => {
      const l = { ...layer } as LayerSpecification & { source?: string; metadata?: unknown };
      l.id = `${ns}/${layer.id}`;
      if ("source" in layer && typeof layer.source === "string") l.source = `${ns}/${layer.source}`;
      l.metadata = { ...((layer as { metadata?: object }).metadata ?? {}), [LAYER_META_KEY]: collectionId };
      return l as LayerSpecification;
    });

  return { sources, parquetSources, layers, name: style.name };
}

const FILL = "#3b6fb6";
const LINE = "#1f4e8c";

/** A plain style for vector layers when a collection publishes none: fill, line and point per layer. */
export function fallbackVectorLayers(sourceId: string, sourceLayers: (string | undefined)[], collectionId: string): LayerSpecification[] {
  const ns = namespaceFor(collectionId);
  const metadata = { [LAYER_META_KEY]: collectionId };
  return sourceLayers.flatMap((sourceLayer, i) => {
    const base = { source: sourceId, metadata, ...(sourceLayer ? { "source-layer": sourceLayer } : {}) };
    const suffix = sourceLayer ?? String(i);
    return [
      {
        ...base,
        id: `${ns}/${suffix}-fill`,
        type: "fill",
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": FILL, "fill-opacity": 0.35, "fill-outline-color": LINE },
      },
      {
        ...base,
        id: `${ns}/${suffix}-line`,
        type: "line",
        filter: ["any", ["==", ["geometry-type"], "LineString"], ["==", ["geometry-type"], "Polygon"]],
        paint: { "line-color": LINE, "line-width": 1 },
      },
      {
        ...base,
        id: `${ns}/${suffix}-point`,
        type: "circle",
        filter: ["==", ["geometry-type"], "Point"],
        paint: { "circle-color": FILL, "circle-radius": 4, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1 },
      },
    ] as LayerSpecification[];
  });
}
