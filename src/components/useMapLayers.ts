import type { FilterSpecification, LayerSpecification, Map as MapLibreMap, SourceSpecification } from "maplibre-gl";
import { useEffect } from "react";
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

/**
 * Add a set of sources and layers to the provider's map while mounted, and report them for the legend.
 * Applies a user opacity (multiplied with the style's own) and an attribute filter (combined with the style's own).
 */
export function useMapLayers(collectionId: string, set: LayerSet | null, opacity?: number, filter?: FilterSpecification) {
  const { map, setRenderedLayers } = usePortolan();

  useEffect(() => {
    if (!map || !set) return;
    const before = firstBasemapSymbol(map);
    for (const [id, source] of Object.entries(set.sources)) {
      if (!map.getSource(id)) map.addSource(id, source);
    }
    for (const layer of set.layers) {
      if (!map.getLayer(layer.id)) map.addLayer(layer, before);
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
  }, [map, set, collectionId, setRenderedLayers]);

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
}
