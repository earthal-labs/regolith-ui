import type { ExpressionSpecification, FilterSpecification, LayerSpecification, Map as MapLibreMap, SourceSpecification } from "maplibre-gl";
import { useEffect } from "react";
import { symbologyPaint, symbolizeLayers, type Symbology } from "../catalog/symbology";
import { narrowLayerZoom, zoomRange } from "../catalog/zoom";
import { usePortolan } from "../context/PortolanContext";

export interface LayerSet {
  sources: Record<string, SourceSpecification>;
  layers: LayerSpecification[];
}

const OPACITY_PROPS: Partial<Record<LayerSpecification["type"], string[]>> = {
  fill: ["fill-opacity"],
  line: ["line-opacity"],
  circle: ["circle-opacity", "circle-stroke-opacity"],
  raster: ["raster-opacity"],
  symbol: ["text-opacity", "icon-opacity"],
  "fill-extrusion": ["fill-extrusion-opacity"],
  heatmap: ["heatmap-opacity"],
};

/** The first label layer of the basemap, so data draws under place names. */
export function firstBasemapSymbol(map: MapLibreMap): string | undefined {
  return map.getStyle()?.layers?.find((l) => l.type === "symbol" && !l.id.startsWith("regolith:"))?.id;
}

/** Paint properties a symbology may set, per layer type, so switching it off can put the style's own values back. */
const SYMBOLOGY_PROPS: Partial<Record<LayerSpecification["type"], string[]>> = {
  fill: ["fill-color"],
  "fill-extrusion": ["fill-extrusion-color"],
  line: ["line-color", "line-width"],
  circle: ["circle-color", "circle-radius"],
};

/** How a vector layer is symbolized and how to read a field: `["get", f]`, or feature state for joined columns. */
export interface VectorSymbology {
  symbology: Symbology | undefined;
  valueOf: (field: string) => ExpressionSpecification;
  /** Changes when `valueOf` reads fields differently (a join's columns arrived, say). */
  key: string;
}

/** Read a field from the tiles, or from feature state when it is one of `joined`. */
export function fieldReader(joined: Iterable<string>): (field: string) => ExpressionSpecification {
  const set = new Set(joined);
  return (field) => (set.has(field) ? ["feature-state", field] : ["get", field]) as ExpressionSpecification;
}

/**
 * Add a set of sources and layers to the provider's map while mounted, and report them for the legend.
 * Applies a user opacity (multiplied with the style's own) and an attribute filter (combined with the style's own).
 */
export function useMapLayers(collectionId: string, set: LayerSet | null, opacity?: number, filter?: FilterSpecification, vector?: VectorSymbology) {
  const { map, setRenderedLayers, getCollection } = usePortolan();
  const range = zoomRange(getCollection(collectionId));
  const rangeKey = `${range.min ?? ""}:${range.max ?? ""}`;

  useEffect(() => {
    if (!map || !set) return;
    const before = firstBasemapSymbol(map);
    for (const [id, source] of Object.entries(set.sources)) {
      if (!map.getSource(id)) map.addSource(id, source);
    }
    for (const layer of set.layers) {
      // The collection's `regolith:zoom` narrows every layer's zoom range (e.g. a national raster that hands off to areas).
      if (!map.getLayer(layer.id)) map.addLayer(narrowLayerZoom(layer, range), before);
    }
    setRenderedLayers(collectionId, set.layers);
    return () => {
      setRenderedLayers(collectionId, null);
      try {
        for (const layer of set.layers) if (map.getLayer(layer.id)) map.removeLayer(layer.id);
        for (const id of Object.keys(set.sources)) if (map.getSource(id)) map.removeSource(id);
      } catch {
        // The map was already removed (the whole tree is unmounting).
      }
    };
    // range is compared by value through rangeKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, set, collectionId, setRenderedLayers, rangeKey]);

  useEffect(() => {
    if (!map || !set) return;
    const factor = opacity ?? 1;
    for (const layer of set.layers) {
      if (!map.getLayer(layer.id)) continue;
      for (const prop of OPACITY_PROPS[layer.type] ?? []) {
        const base = (layer.paint as Record<string, unknown> | undefined)?.[prop];
        if (base !== undefined && typeof base !== "number") continue; // data-driven opacity: leave it alone
        map.setPaintProperty(layer.id, prop as "fill-opacity", (typeof base === "number" ? base : 1) * factor);
      }
    }
  }, [map, set, opacity]);

  useEffect(() => {
    if (!map || !set) return;
    for (const layer of set.layers) {
      if (layer.type === "raster" || layer.type === "background" || !map.getLayer(layer.id)) continue;
      const own = (layer as { filter?: FilterSpecification }).filter;
      const combined = own && filter ? (["all", own, filter] as FilterSpecification) : (filter ?? own ?? null);
      map.setFilter(layer.id, combined);
    }
  }, [map, set, filter]);

  // A symbology from the Symbology panel (or the catalog) repaints the layers in place: nothing is fetched again.
  const symbology = vector?.symbology;
  const symKey = vector ? `${JSON.stringify(symbology ?? null)}|${vector.key}` : "";
  useEffect(() => {
    if (!map || !set || !vector) return;
    const paint = symbology ? symbologyPaint(set.layers, symbology, vector.valueOf) : new Map<string, Record<string, unknown>>();
    for (const layer of set.layers) {
      if (!map.getLayer(layer.id)) continue;
      const own = (layer.paint as Record<string, unknown> | undefined) ?? {};
      const mine = paint.get(layer.id) ?? {};
      for (const prop of SYMBOLOGY_PROPS[layer.type] ?? []) {
        const value = prop in mine ? mine[prop] : own[prop];
        if (JSON.stringify(map.getPaintProperty(layer.id, prop as "fill-color") ?? null) === JSON.stringify(value ?? null)) continue;
        map.setPaintProperty(layer.id, prop as "fill-color", value as never);
      }
    }
    setRenderedLayers(collectionId, symbolizeLayers(set.layers, symbology, vector.valueOf));
    // symbology and vector are compared by value through symKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, set, symKey, collectionId, setRenderedLayers, rangeKey]);
}
