import { useEffect, useState } from "react";
import type { PortolanAsset } from "../catalog/types";

/** Files found to be in another projection, so a second look (another page, a remount) answers at once. */
const found = new Set<string>();

/**
 * Whether a raster the catalog lists no projection for (see `unlistedRaster`) is in fact not Web Mercator, so the map
 * can't draw it. False while its header is being read, and when the file doesn't say: the map then draws it as before.
 */
export function useProjectionMissing(asset: PortolanAsset | undefined): boolean {
  const href = asset?.href;
  const [missing, setMissing] = useState<string | undefined>(() => (href && found.has(href) ? href : undefined));
  useEffect(() => {
    if (!href || found.has(href)) return;
    let live = true;
    // The header reader loads here, on first need. If it can't load, the raster draws as before.
    void import("../catalog/tiffProjection")
      .then((reader) => reader.tiffProjectionCached(href))
      .then((projection) => {
        if (!projection || projection.webMercator) return;
        found.add(href);
        if (live) setMissing(href);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [href]);
  return !!href && (missing === href || found.has(href));
}
