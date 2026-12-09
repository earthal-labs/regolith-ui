import type { LayerSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { itemsRamp, rasterRamp, type RasterRamp } from "../catalog/colormap";
import { decodeRasterFrame, rampRGBA } from "../catalog/rasterFrames";
import { isCOG, renderPath } from "../catalog/render";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY } from "../catalog/style";
import { itemTimes, stepIndexAt, stepItems, toInstant } from "../catalog/time";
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
  const { map, time, timeSummary, playing, playInterval, opacity, fetch, setRenderedLayers, setProblem, setLayerLoading } = usePortolan();
  const { items, loading } = useItems(collectionId);
  const steps = useMemo(() => stepItems(items, timeSummary?.period ?? "day"), [items, timeSummary]);
  const times = useMemo(() => itemTimes(steps), [steps]);
  const byTime = useMemo(() => frameHrefs(steps), [steps]);
  const ramp = useMemo<RasterRamp | undefined>(() => itemsRamp(steps), [steps]);
  const drawable = !loading && ramp !== undefined && byTime.size > 0 && byTime.size === steps.length;
  const [failed, setFailed] = useState<string | null>(null);
  const layer = useRef<AnimatedRasterGL | null>(null);
  const pending = useRef(new Map<string, Promise<void>>());
  const wanted = useRef(new Set<string>());
  const queue = useRef<{ key: string; resolve: () => void; reject: (e: unknown) => void }[]>([]);
  const active = useRef(0);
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
    const jobs = queue.current;
    return () => {
      setRenderedLayers(collectionId, null);
      layer.current = null;
      loads.clear();
      for (const job of jobs.splice(0)) job.resolve();
      try {
        if (map.getLayer(id)) map.removeLayer(id);
      } catch {
        // The map is already gone.
      }
    };
  }, [map, drawable, ramp, failed, id, collection, collectionId, setRenderedLayers]);

  useEffect(() => layer.current?.setOpacity(opacity[collectionId] ?? 1), [opacity, collectionId, drawable, map]);

  // Frames decode at most two at a time, newest wish first. Scrubbing asks for many steps in a second; ones the slider
  // has already left are dropped before they start, so memory and the GPU stay bounded on phones.
  const pump = () => {
    while (active.current < 2 && queue.current.length > 0) {
      const job = queue.current.pop()!;
      const gl = layer.current;
      const href = byTime.get(job.key);
      if (!gl || !href || !ramp || !wanted.current.has(job.key) || gl.hasFrame(job.key)) {
        pending.current.delete(job.key);
        job.resolve();
        continue;
      }
      active.current++;
      decodeRasterFrame(href, ramp, fetch)
        .then((frame) => {
          if (layer.current === gl) gl.addFrame(job.key, frame);
          job.resolve();
        })
        .catch((e: unknown) => {
          const message = `Could not draw ${href}: ${e instanceof Error ? e.message : String(e)}`;
          setProblem(collectionId, message);
          if (!layer.current?.hasFrame(job.key)) setFailed(message);
          job.reject(e);
        })
        .finally(() => {
          pending.current.delete(job.key);
          active.current--;
          pump();
        });
    }
  };
  const load = (key: string): Promise<void> => {
    const gl = layer.current;
    if (!gl || !byTime.has(key) || !ramp || gl.hasFrame(key)) return Promise.resolve();
    let p = pending.current.get(key);
    // Already waiting: move it to the front of the line.
    const waiting = queue.current.findIndex((j) => j.key === key);
    if (p && waiting >= 0) queue.current.push(...queue.current.splice(waiting, 1));
    if (!p) {
      p = new Promise<void>((resolve, reject) => queue.current.push({ key, resolve, reject }));
      p.catch(() => {});
      pending.current.set(key, p);
      pump();
    }
    return p;
  };

  // Loading until the items are in, and again whenever the frame for the current step is still being decoded.
  useEffect(() => {
    if (loading) setLayerLoading(collectionId, true);
    return () => setLayerLoading(collectionId, false);
  }, [loading, collectionId, setLayerLoading]);

  // Show the current step, and decode the next few (or neighbours when paused).
  useEffect(() => {
    if (!drawable || times.length === 0 || !layer.current) return;
    const i = stepIndexAt(times, time);
    const key = times[i]!;
    const gl = layer.current;
    let live = true;
    const ahead = playing ? prefetch : 2;
    const keys = [key, ...Array.from({ length: Math.min(ahead, times.length - 1) }, (_, k) => times[(i + k + 1) % times.length]!)];
    if (!playing && i > 0) keys.push(times[i - 1]!);
    wanted.current = new Set(keys);
    // Neighbours queue first so the current step, pushed last, is decoded first.
    for (const k of keys.slice(1).reverse()) void load(k).catch(() => {});
    if (!gl.hasFrame(key)) setLayerLoading(collectionId, true);
    load(key).then(
      () => {
        if (live && layer.current === gl && gl.hasFrame(key)) gl.show(key, playing ? playInterval : jumpDuration, playing);
        if (live) setLayerLoading(collectionId, false);
      },
      () => live && setLayerLoading(collectionId, false),
    );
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
