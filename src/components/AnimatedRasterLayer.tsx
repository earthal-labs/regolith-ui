import type { LayerSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { itemsRamp, rasterRamp, type RasterRamp } from "../catalog/colormap";
import { decodeRasterFrame, rampRGBA, type RasterFrame } from "../catalog/rasterFrames";
import { isCOG, renderPath } from "../catalog/render";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY } from "../catalog/style";
import { itemTimes, stepItems, toInstant } from "../catalog/time";
import type { PortolanCollection, PortolanItem } from "../catalog/types";
import { zoomRange } from "../catalog/zoom";
import { useCollection, useItems, usePortolan } from "../context/PortolanContext";
import { AnimatedRasterGL } from "./animatedRaster";
import { firstBasemapSymbol } from "./useMapLayers";
import { useFramePlayer } from "./useFramePlayer";

export interface AnimatedRasterLayerProps {
  collectionId: string;
  /** Drawn instead when the items aren't single-band Web Mercator COGs with a value range. */
  fallback?: ReactNode;
  /** Frames decoded ahead of the current one while playing. Default 8. */
  prefetch?: number;
  /** Cross-fade length for a jump (dragging the slider), in ms. Default 280. */
  jumpDuration?: number;
}

/** The single-band COG asset of an item, if it has one. */
function itemCog(item: PortolanItem) {
  const path = renderPath({ id: item.id, assets: item.assets, columns: [], raw: {}, itemLinks: [] } as unknown as PortolanCollection);
  return path.kind === "cog" && isCOG(path.asset) && rasterRamp(path.asset) ? path.asset : undefined;
}

/**
 * Each step's COG href, keyed by the step's canonical time (`toInstant`), the same form the slider and `itemTimes` use.
 */
export function frameHrefs(steps: PortolanItem[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const item of steps) {
    const cog = itemCog(item);
    const t = toInstant(item.start);
    if (t && cog) m.set(t, cog.href);
  }
  return m;
}

/**
 * A time series of small single-band COGs drawn as one smooth animation: frames are decoded whole, kept on the GPU,
 * and blended between steps while playing (an eased cross-fade on a jump), like a weather radar loop. It fades out over
 * the last zoom level below the collection's `regolith:zoom` max, so finer layers can take over.
 *
 * Every frame must share one grid (same bounds and size). `CollectionLayer` uses this for collections marked
 * `regolith:animate`; anything it can't draw goes to `fallback`.
 */
export function AnimatedRasterLayer({ collectionId, fallback = null, prefetch = 8, jumpDuration = 280 }: AnimatedRasterLayerProps): ReactElement | null {
  const collection = useCollection(collectionId);
  const { map, timeSummary, opacity, fetch, setRenderedLayers, setLayerLoading } = usePortolan();
  const { items, loading } = useItems(collectionId);
  const steps = useMemo(() => stepItems(items, timeSummary?.period ?? "day"), [items, timeSummary]);
  const times = useMemo(() => itemTimes(steps), [steps]);
  const byTime = useMemo(() => frameHrefs(steps), [steps]);
  const ramp = useMemo<RasterRamp | undefined>(() => itemsRamp(steps), [steps]);
  const drawable = !loading && ramp !== undefined && byTime.size > 0 && byTime.size === steps.length;
  const [failed, setFailed] = useState<string | null>(null);
  const layer = useRef<AnimatedRasterGL | null>(null);
  const id = `${namespaceFor(collectionId)}/animated`;

  const player = useFramePlayer<RasterFrame>({
    collectionId,
    target: layer,
    times,
    drawable: drawable && !failed,
    decode: (key) => decodeRasterFrame(byTime.get(key)!, ramp!, fetch),
    onFailed: setFailed,
    prefetch,
    jumpDuration,
    deps: [map, failed],
  });

  // Add the custom layer while drawable.
  useEffect(() => {
    if (!map || !drawable || !ramp || failed) return;
    const gl = new AnimatedRasterGL(id, rampRGBA(ramp));
    gl.range = zoomRange(collection);
    layer.current = gl;
    map.addLayer(gl, firstBasemapSymbol(map));
    // A stand-in spec so the legend shows the ramp and the draw order includes the layer.
    setRenderedLayers(collectionId, [
      { id, type: "raster", source: id, metadata: { [LAYER_META_KEY]: collectionId, [RAMP_META_KEY]: ramp } } as LayerSpecification,
    ]);
    return () => {
      setRenderedLayers(collectionId, null);
      layer.current = null;
      player.reset();
      try {
        if (map.getLayer(id)) map.removeLayer(id);
      } catch {
        // The map is already gone.
      }
    };
    // player.reset only touches refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, drawable, ramp, failed, id, collection, collectionId, setRenderedLayers]);

  useEffect(() => layer.current?.setOpacity(opacity[collectionId] ?? 1), [opacity, collectionId, drawable, map]);

  // Loading until the items are in.
  useEffect(() => {
    if (loading) setLayerLoading(collectionId, true);
    return () => setLayerLoading(collectionId, false);
  }, [loading, collectionId, setLayerLoading]);

  if (loading) return null;
  if (!drawable || failed) return <>{fallback}</>;
  return null;
}
