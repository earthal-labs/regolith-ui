import type { LayerSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { rampRGBA } from "../catalog/rasterFrames";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY } from "../catalog/style";
import { itemTimes, stepItems, toInstant } from "../catalog/time";
import type { PortolanItem } from "../catalog/types";
import { decodeWindFrame, windDrawable, windOf, windRamp, type WindFrame } from "../catalog/wind";
import { zoomRange } from "../catalog/zoom";
import { useCollection, useItems, usePortolan } from "../context/PortolanContext";
import { AnimatedRasterGL } from "./animatedRaster";
import { useFramePlayer, type FrameTarget } from "./useFramePlayer";
import { firstBasemapSymbol } from "./useMapLayers";
import { WindParticlesGL } from "./windParticles";

/** The coloured field is see-through, so layers under it (temperature, say) still show between the streaks. */
export const FIELD_OPACITY = 0.6;

export interface WindLayerProps {
  collectionId: string;
  /** Drawn instead when the collection has no usable `regolith:wind` or a step can't be decoded. */
  fallback?: ReactNode;
  /** Steps decoded ahead of the current one while playing. Default 6. */
  prefetch?: number;
  /** Cross-fade length for a jump (dragging the slider), in ms. Default 280. */
  jumpDuration?: number;
}

/**
 * Wind drawn as flowing streaks: particles carried by the u and v bands named in the collection's `regolith:wind`,
 * over a field coloured by wind speed or a chosen band (gusts, say), like a weather app's wind map. Follows the shared
 * time like `AnimatedRasterLayer`: steps blend into each other while playing, and the streaks keep flowing while
 * paused. Fewer particles and frames on phones; still streaks with reduced motion. With `style: "overlay"` it draws white
 * streaks alone, to lay over any other layer.
 *
 * `CollectionLayer` uses this for collections with `regolith:wind`.
 */
export function WindLayer({ collectionId, fallback = null, prefetch = 6, jumpDuration = 280 }: WindLayerProps): ReactElement | null {
  const collection = useCollection(collectionId);
  const { map, timeSummary, opacity, fetch, setRenderedLayers, setLayerLoading } = usePortolan();
  const { items, loading } = useItems(collectionId);
  const spec = useMemo(() => windOf(collection), [collection]);
  const steps = useMemo(() => stepItems(items, timeSummary?.period ?? "day"), [items, timeSummary]);
  const times = useMemo(() => itemTimes(steps), [steps]);
  const byTime = useMemo(() => {
    const m = new Map<string, PortolanItem>();
    for (const item of steps) {
      const t = toInstant(item.start);
      if (t) m.set(t, item);
    }
    // A single undated item is one still step.
    if (m.size === 0 && steps.length === 1) m.set("", steps[0]!);
    return m;
  }, [steps]);
  const keys = useMemo(() => (times.length > 0 ? times : [...byTime.keys()]), [times, byTime]);
  const ramp = useMemo(() => (spec ? windRamp(spec, steps) : undefined), [spec, steps]);
  const drawable = !loading && !!spec && !!ramp && byTime.size > 0 && windDrawable(spec, steps);
  const [failed, setFailed] = useState<string | null>(null);
  const target = useRef<FrameTarget<WindFrame> | null>(null);
  const layers = useRef<{ field: AnimatedRasterGL | null; particles: WindParticlesGL } | null>(null);
  const base = namespaceFor(collectionId);

  const player = useFramePlayer<WindFrame>({
    collectionId,
    target,
    times: keys,
    drawable: drawable && !failed,
    decode: (key) => decodeWindFrame(byTime.get(key)!, spec!, ramp!, fetch),
    onFailed: setFailed,
    prefetch,
    jumpDuration,
    deps: [map, failed],
  });

  useEffect(() => {
    if (!map || !drawable || !spec || !ramp || failed) return;
    const rgba = rampRGBA(ramp);
    const range = zoomRange(collection);
    const field = spec.style === "field" ? new AnimatedRasterGL(`${base}/wind-field`, rgba) : null;
    const particles = new WindParticlesGL(`${base}/wind`, { ramp: rgba, white: spec.style !== "streaks", speedRange: [0, ramp.max] });
    if (field) {
      field.range = range;
      field.opacity = FIELD_OPACITY;
    }
    particles.range = range;
    const before = firstBasemapSymbol(map);
    if (field) map.addLayer(field, before);
    map.addLayer(particles, before);
    layers.current = { field, particles };
    player.attach({
      hasFrame: (key) => particles.hasFrame(key) && (!field || field.hasFrame(key)),
      addFrame: (key, frame) => {
        particles.addFrame(key, frame.grid);
        if (field && frame.field) field.addFrame(key, frame.field);
      },
      show: (key, duration, linear) => {
        field?.show(key, duration, linear);
        particles.show(key, duration, linear);
      },
      capacity: () => Math.min(particles.maxFrames, field?.capacity() ?? Infinity),
    });
    // Stand-in specs, bottom first, so the legend shows the ramp and the draw order keeps the streaks on top.
    const stand = (id: string, legend: boolean) =>
      ({ id, type: "raster", source: id, metadata: { [LAYER_META_KEY]: collectionId, ...(legend ? { [RAMP_META_KEY]: ramp } : {}) } }) as LayerSpecification;
    // White overlay streaks have no colours to explain, so no legend ramp.
    setRenderedLayers(collectionId, field ? [stand(field.id, true), stand(particles.id, false)] : [stand(particles.id, spec.style === "streaks")]);
    return () => {
      setRenderedLayers(collectionId, null);
      player.attach(null);
      layers.current = null;
      try {
        for (const l of [particles, field]) if (l && map.getLayer(l.id)) map.removeLayer(l.id);
      } catch {
        // The map is already gone.
      }
    };
    // player.attach only touches refs and a counter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, drawable, spec, ramp, failed, base, collection, collectionId, setRenderedLayers]);

  useEffect(() => {
    const o = opacity[collectionId] ?? 1;
    layers.current?.field?.setOpacity(o * FIELD_OPACITY);
    layers.current?.particles.setOpacity(o);
  }, [opacity, collectionId, drawable, map]);

  useEffect(() => {
    if (loading) setLayerLoading(collectionId, true);
    return () => setLayerLoading(collectionId, false);
  }, [loading, collectionId, setLayerLoading]);

  if (loading) return null;
  if (!drawable || failed) return <>{fallback}</>;
  return null;
}
