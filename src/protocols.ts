import { addProtocol } from "maplibre-gl";
import { Protocol, PMTiles } from "pmtiles";
import { rampColorFunction, type RasterRamp } from "./catalog/colormap";

let pmtilesProtocol: Protocol | null = null;
let registered = false;

/** Register the `pmtiles://` and `cog://` protocols with MapLibre. Safe to call more than once. */
export function registerProtocols(): Protocol {
  if (!pmtilesProtocol) pmtilesProtocol = new Protocol({ metadata: true });
  if (!registered) {
    addProtocol("pmtiles", pmtilesProtocol.tile);
    // The COG reader (geotiff and its codecs) loads on the first cog:// request.
    addProtocol("cog", async (params) => {
      const { cogProtocol } = await import("@geomatico/maplibre-cog-protocol");
      return cogProtocol(params);
    });
    registered = true;
  }
  return pmtilesProtocol;
}

/** A shared PMTiles reader for `url`, so metadata and tiles use one cache. */
export function getPMTiles(url: string): PMTiles {
  const protocol = registerProtocols();
  let archive = protocol.get(url);
  if (!archive) {
    archive = new PMTiles(url);
    protocol.add(archive);
  }
  return archive;
}

/**
 * Colour a single-band COG with a ramp (or clear it with undefined). Call before its tiles are requested.
 * The colouring applies to every layer that draws `url` (without the cog:// prefix).
 */
export async function colorCog(url: string, ramp: RasterRamp | undefined): Promise<void> {
  registerProtocols();
  const { setColorFunction } = await import("@geomatico/maplibre-cog-protocol");
  setColorFunction(url, ramp ? (rampColorFunction(ramp) as Parameters<typeof setColorFunction>[1]) : undefined);
}
