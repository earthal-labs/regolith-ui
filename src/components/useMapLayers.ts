import type { LayerSpecification, Map as MapLibreMap, SourceSpecification } from "maplibre-gl";
import { useEffect } from "react";
import { usePortolan } from "../context/PortolanContext";

export interface LayerSet {
  sources: Record<string, SourceSpecification>;
  layers: LayerSpecification[];
}

/** The first label layer of the basemap, so data draws under place names. */
function firstSymbolLayer(map: MapLibreMap): string | undefined {
  return map.getStyle()?.layers?.find((l) => l.type === "symbol" && !l.id.startsWith("regolith:"))?.id;
}

/**
 * Add a set of sources and layers to the provider's map while mounted, and report them for the legend.
 * Removes them when unmounted or when `set` changes.
 */
export function useMapLayers(collectionId: string, set: LayerSet | null, opacity?: number) {
  const { map, setRenderedLayers } = usePortolan();

  useEffect(() => {
    if (!map || !set) return;
    const before = firstSymbolLayer(map);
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
    if (!map || !set || opacity === undefined) return;
    for (const layer of set.layers) {
      const prop =
        layer.type === "fill" ? "fill-opacity" :
        layer.type === "line" ? "line-opacity" :
        layer.type === "circle" ? "circle-opacity" :
        layer.type === "raster" ? "raster-opacity" : undefined;
      if (prop && map.getLayer(layer.id)) map.setPaintProperty(layer.id, prop, opacity);
    }
  }, [map, set, opacity]);
}
