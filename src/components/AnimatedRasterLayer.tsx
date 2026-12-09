import type { LayerSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { itemsRamp, rasterRamp, type RasterRamp } from "../catalog/colormap";
import { decodeRasterFrame, rampRGBA } from "../catalog/rasterFrames";
import { isCOG, renderPath } from "../catalog/render";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY } from "../catalog/style";
import { itemTimes, stepIndexAt, stepItems } from "../catalog/time";
import type { PortolanCollection, PortolanItem } from "../catalog/types";
import { zoomRange } from "../catalog/zoom";
import { useCollection, useItems, usePortolan } from "../context/PortolanContext";
import { AnimatedRasterGL } from "./animatedRaster";
import { firstBasemapSymbol } from "./useMapLayers";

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
 * Each step's COG href, keyed by the step's time in the same normalised ISO form as `itemTimes` (so
 * "2026-12-08T19:00:00Z" and "2026-12-08T19:00:00.000Z" match).
 */
export function frameHrefs(steps: PortolanItem[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const item of steps) {
    const cog = itemCog(item);
    if (item.start && cog) m.set(new Date(item.start).toISOString(), cog.href);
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
  const { map, time, timeSummary, playing, playInterval, opacity, fetch, setRenderedLayers, setProblem } = usePortolan();
  const { items, loading } = useItems(collectionId);
  const steps = useMemo(() => stepItems(items, timeSummary?.period ?? "day"), [items, timeSummary]);
  const times = useMemo(() => itemTimes(steps), [steps]);
  const byTime = useMemo(() => frameHrefs(steps), [steps]);
  const ramp = useMemo<RasterRamp | undefined>(() => itemsRamp(steps), [steps]);
  const drawable = !loading && ramp !== undefined && byTime.size > 0 && byTime.size === steps.length;
  const [failed, setFailed] = useState<string | null>(null);
  const layer = useRef<AnimatedRasterGL | null>(null);
  const pending = useRef(new Map<string, Promise<void>>());
  const id = `${namespaceFor(collectionId)}/animated`;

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
    const loads = pending.current;
    return () => {
      setRenderedLayers(collectionId, null);
      layer.current = null;
      loads.clear();
      try {
        if (map.getLayer(id)) map.removeLayer(id);
      } catch {
        // The map is already gone.
      }
    };
  }, [map, drawable, ramp, failed, id, collection, collectionId, setRenderedLayers]);

  useEffect(() => layer.current?.setOpacity(opacity[collectionId] ?? 1), [opacity, collectionId, drawable, map]);

  const load = (key: string): Promise<void> => {
    const gl = layer.current;
    const href = byTime.get(key);
    if (!gl || !href || !ramp) return Promise.resolve();
    if (gl.hasFrame(key)) return Promise.resolve();
    let p = pending.current.get(key);
    if (!p) {
      p = decodeRasterFrame(href, ramp, fetch).then((frame) => {
        if (layer.current === gl) gl.addFrame(key, frame);
      });
      p.catch((e: unknown) => {
        pending.current.delete(key);
        const message = `Could not draw ${href}: ${e instanceof Error ? e.message : String(e)}`;
        setProblem(collectionId, message);
        if (!layer.current?.hasFrame(key)) setFailed(message);
      });
      pending.current.set(key, p);
    }
    return p;
  };

  // Show the current step, and decode the next few (or neighbours when paused).
  useEffect(() => {
    if (!drawable || times.length === 0 || !layer.current) return;
    const i = stepIndexAt(times, time);
    const key = times[i]!;
    const gl = layer.current;
    let live = true;
    load(key).then(
      () => {
        if (live && layer.current === gl && gl.hasFrame(key)) gl.show(key, playing ? playInterval : jumpDuration, playing);
      },
      () => {},
    );
    const ahead = playing ? prefetch : 2;
    for (let k = 1; k <= ahead; k++) void load(times[(i + k) % times.length]!).catch(() => {});
    if (!playing && i > 0) void load(times[i - 1]!).catch(() => {});
    return () => {
      live = false;
    };
    // load reads refs and memoised values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawable, times, time, playing, playInterval, prefetch, jumpDuration, map, failed]);

  if (loading) return null;
  if (!drawable || failed) return <>{fallback}</>;
  return null;
}
