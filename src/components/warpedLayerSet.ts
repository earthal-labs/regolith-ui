import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { RasterRamp } from "../catalog/colormap";
import type { CrsDefinition } from "../catalog/crs";
import { colorWarped, warpCog, type WarpedRaster } from "../catalog/reproject";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY } from "../catalog/style";
import type { LayerSet } from "./useMapLayers";

const warps = new Map<string, Promise<WarpedRaster>>();

/** warpCog, cached by URL for the life of the page, so a layer, its time steps and symbology changes share one read. */
export function warpCogCached(href: string, crs: CrsDefinition): Promise<WarpedRaster> {
  let hit = warps.get(href);
  if (!hit) {
    hit = warpCog(href, crs);
    warps.set(href, hit);
    hit.catch(() => warps.delete(href));
  }
  return hit;
}

/** Object URLs made for warped images, oldest first; the oldest are revoked past the cap (the map has decoded them by then). */
const images: string[] = [];
const MAX_IMAGES = 24;

async function imageUrl(width: number, height: number, rgba: Uint8ClampedArray): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("the browser could not encode the warped image");
  const url = URL.createObjectURL(blob);
  images.push(url);
  while (images.length > MAX_IMAGES) URL.revokeObjectURL(images.shift()!);
  return url;
}

/**
 * A COG in another projection, warped to Web Mercator in the browser and drawn as one image. Single-band data takes the
 * ramp; other files keep their own colours. `suffix` keeps a time step's ids apart from the others'.
 */
export async function warpedLayerSet(href: string, crs: CrsDefinition, collectionId: string, ramp?: RasterRamp, suffix = ""): Promise<LayerSet> {
  const warped = await warpCogCached(href, crs);
  const rgba = colorWarped(warped.source, warped.indices, ramp);
  const url = await imageUrl(warped.grid.width, warped.grid.height, rgba);
  const id = `${namespaceFor(collectionId)}/warped${suffix}`;
  return {
    sources: { [id]: { type: "image", url, coordinates: warped.grid.corners } as SourceSpecification },
    layers: [
      {
        id,
        type: "raster",
        source: id,
        paint: { "raster-resampling": "nearest", "raster-fade-duration": 0 },
        metadata: { [LAYER_META_KEY]: collectionId, ...(ramp ? { [RAMP_META_KEY]: ramp } : {}) },
      } as LayerSpecification,
    ],
  };
}
