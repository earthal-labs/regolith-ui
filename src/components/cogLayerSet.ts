import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { RasterRamp } from "../catalog/colormap";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY } from "../catalog/style";
import type { LayerSet } from "./useMapLayers";

/** The raster source and layer for a COG; a ramp is recorded on the layer for the legend. */
export function cogLayerSet(url: string, collectionId: string, ramp?: RasterRamp): LayerSet {
  const ns = namespaceFor(collectionId);
  return {
    sources: { [`${ns}/cog`]: { type: "raster", url: `cog://${url}`, tileSize: 256 } as SourceSpecification },
    layers: [
      {
        id: `${ns}/cog`,
        type: "raster",
        source: `${ns}/cog`,
        metadata: { [LAYER_META_KEY]: collectionId, ...(ramp ? { [RAMP_META_KEY]: ramp } : {}) },
      } as LayerSpecification,
    ],
  };
}
