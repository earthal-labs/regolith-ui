import type { LayerSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { rampRGBA } from "../catalog/rasterFrames";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY, RAMP_TITLE_META_KEY } from "../catalog/style";
import { itemTimes, stepIndexAt, stepItems, toInstant, type TimePeriod } from "../catalog/time";
import { itemsRamp, type RasterRamp } from "../catalog/colormap";
import { decodeRasterFrame } from "../catalog/rasterFrames";
import { displayLUT, rasterSymbologyRamp } from "../catalog/symbology";
import { frameHrefs } from "./AnimatedRasterLayer";
import type { PortolanItem } from "../catalog/types";
import { decodeWindFrame, WIND_MAX_WIDTH, windDrawable, windOf, windRamp, type WindFrame } from "../catalog/wind";
import { zoomRange } from "../catalog/zoom";
import { useCollection, useItems, usePortolan } from "../context/PortolanContext";
import { AnimatedRasterGL } from "./animatedRaster";
import { useFramePlayer, type FrameTarget } from "./useFramePlayer";
import { firstBasemapSymbol } from "./useMapLayers";
import { WindParticlesGL } from "./windParticles";
import { useT } from "../i18n/I18n";

/** The coloured field is see-through, so layers under it (temperature, say) still show between the streaks. */
export const FIELD_OPACITY = 0.6;

/** The layer wind streaks are coloured by: its items' single-band COGs by time, and its catalog ramp. */
function useTintSource(collectionId: string | undefined, period: TimePeriod) {
  const { items, loading } = useItems(collectionId);
  return useMemo(() => {
    if (!collectionId || loading) return undefined;
    const steps = stepItems(items, period);
    const hrefs = frameHrefs(steps);
    const ramp = itemsRamp(steps);
    if (!ramp || hrefs.size === 0) return undefined;
    return { hrefs, times: [...hrefs.keys()].sort(), ramp };
  }, [collectionId, items, loading, period]);
}

export interface WindLayerProps {
  /** The id of the catalog collection to use. */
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
  const { map, timeSummary, opacity, fetch, setRenderedLayers, setLayerLoading, symbologyFor, setSymbologyTarget, getCollection, titleOf } = usePortolan();
  const t = useT();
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

  // Symbology: the field's colours and range, how the streaks are coloured, and whether the field shows.
  const sym = symbologyFor(collectionId);
  const display = useMemo(() => (ramp ? rasterSymbologyRamp(ramp, sym) : undefined), [ramp, sym]);
  const streaks = sym?.wind?.streaks ?? (spec?.style === "streaks" ? "speed" : "white");
  const showField = sym?.wind?.field !== false;
  // Streaks coloured by another layer: that layer's frame at each step is decoded with the wind.
  const tintId = streaks === "layer" && sym?.wind?.layer && sym.wind.layer !== collectionId && getCollection(sym.wind.layer) ? sym.wind.layer : undefined;
  const tint = useTintSource(tintId, timeSummary?.period ?? "day");
  const tintSym = tintId ? symbologyFor(tintId) : undefined;
  const tintDisplay = useMemo(() => (tint ? rasterSymbologyRamp(tint.ramp, tintSym) : undefined), [tint, tintSym]);
  const tintKey = tint ? `${tintId}|${JSON.stringify(tint.ramp)}` : "";
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    if (!drawable || !ramp || !spec) return;
    setSymbologyTarget(collectionId, { kind: "wind", ramp, field: spec.style === "field" });
    return () => setSymbologyTarget(collectionId, null);
  }, [collectionId, drawable, ramp, spec, setSymbologyTarget]);

  const target = useRef<FrameTarget<WindFrame> | null>(null);
  const layers = useRef<{ field: AnimatedRasterGL | null; particles: WindParticlesGL } | null>(null);
  const base = namespaceFor(collectionId);

  const player = useFramePlayer<WindFrame>({
    collectionId,
    target,
    times: keys,
    drawable: drawable && !failed,
    decode: async (key) => {
      const frame = await decodeWindFrame(byTime.get(key)!, spec!, ramp!, fetch);
      if (tint) {
        // The colouring layer's step for this time (the day containing it for daily data). Its failure costs only colour.
        const href = tint.hrefs.get(tint.times[stepIndexAt(tint.times, key || null)] ?? "");
        if (href) frame.tint = await decodeRasterFrame(href, tint.ramp, fetch, undefined, WIND_MAX_WIDTH).catch(() => undefined);
      }
      return frame;
    },
    onFailed: setFailed,
    prefetch,
    jumpDuration,
    deps: [map, failed, tintKey],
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
        particles.addFrame(key, frame.grid, frame.tint);
        if (field && frame.field) field.addFrame(key, frame.field);
      },
      show: (key, duration, linear) => {
        field?.show(key, duration, linear);
        particles.show(key, duration, linear);
      },
      capacity: () => Math.min(particles.maxFrames, field?.capacity() ?? Infinity),
    });
    setGeneration((g) => g + 1);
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
  }, [map, drawable, spec, ramp, failed, base, collection, collectionId, setRenderedLayers, tintKey]);

  // Colours follow the symbology at once: new lookup tables, no new decoding.
  const colorKey = JSON.stringify([display, tintDisplay, streaks, showField, tintId && titleOf(tintId)]);
  useEffect(() => {
    const l = layers.current;
    if (!l || !ramp || !display || !spec) return;
    const tinted = streaks === "layer" && !!tint && !!tintDisplay;
    l.field?.setRamp(displayLUT(display, ramp));
    l.particles.setColors({
      ramp: tinted ? displayLUT(tintDisplay!, tint!.ramp) : displayLUT(display, ramp),
      white: streaks === "white" || (streaks === "layer" && !tinted),
      tinted,
    });
    l.field?.setOpacity(showField ? (opacity[collectionId] ?? 1) * FIELD_OPACITY : 0);
    // Stand-in specs, bottom first, so the legend explains the colours and the draw order keeps the streaks on top.
    const stand = (id: string, legend?: RasterRamp, title?: string) =>
      ({
        id,
        type: "raster",
        source: id,
        metadata: { [LAYER_META_KEY]: collectionId, ...(legend ? { [RAMP_META_KEY]: legend } : {}), ...(title ? { [RAMP_TITLE_META_KEY]: title } : {}) },
      }) as LayerSpecification;
    const streakLegend = tinted ? tintDisplay : streaks === "speed" && !(l.field && showField) ? display : undefined;
    const streakTitle = tinted ? t("wind.streaks", { name: titleOf(tintId!) }) : undefined;
    setRenderedLayers(collectionId, [
      ...(l.field ? [stand(l.field.id, showField ? display : undefined)] : []),
      stand(l.particles.id, streakLegend, streakTitle),
    ]);
    // display, tintDisplay and the rest are compared by value through colorKey; opacity has its own effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorKey, generation, collectionId, setRenderedLayers]);

  useEffect(() => {
    const o = opacity[collectionId] ?? 1;
    layers.current?.field?.setOpacity(showField ? o * FIELD_OPACITY : 0);
    layers.current?.particles.setOpacity(o);
  }, [opacity, collectionId, drawable, map, showField, generation]);

  useEffect(() => {
    if (loading) setLayerLoading(collectionId, true);
    return () => setLayerLoading(collectionId, false);
  }, [loading, collectionId, setLayerLoading]);

  if (loading) return null;
  if (!drawable || failed) return <>{fallback}</>;
  return null;
}
