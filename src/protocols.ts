import { cogProtocol } from "@geomatico/maplibre-cog-protocol";
import { addProtocol } from "maplibre-gl";
import { Protocol, PMTiles } from "pmtiles";

let pmtilesProtocol: Protocol | null = null;
let registered = false;

/** Register the `pmtiles://` and `cog://` protocols with MapLibre. Safe to call more than once. */
export function registerProtocols(): Protocol {
  if (!pmtilesProtocol) pmtilesProtocol = new Protocol({ metadata: true });
  if (!registered) {
    addProtocol("pmtiles", pmtilesProtocol.tile);
    addProtocol("cog", cogProtocol);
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
