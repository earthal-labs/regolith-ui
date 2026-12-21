import type { FilterSpecification, LayerSpecification, Map as MapLibreMap, SourceSpecification, StyleSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, type ReactElement, type ReactNode } from "react";
import { prefersReducedMotion } from "../ui/media";
import { readGeoParquetCached } from "../catalog/geoparquet";
import { isGeoParquet, renderPath, unlistedRaster } from "../catalog/render";
import { fallbackVectorLayers, namespaceFor, prepareStyle } from "../catalog/style";
import { itemsAt, itemTimes, stepIndexAt, stepItems, summaryItemAt } from "../catalog/time";
import type { PortolanCollection, PortolanItem } from "../catalog/types";
import { useCollection, useItems, usePortolan } from "../context/PortolanContext";
import { narrowLayerZoom, zoomRange } from "../catalog/zoom";
import { colorCog, getPMTiles } from "../protocols";
import { itemsRamp, rasterRamp, type RasterRamp } from "../catalog/colormap";
import { cogLayerSet } from "./cogLayerSet";
import { warpedLayerSet } from "./warpedLayerSet";
import { rasterSymbologyRamp } from "../catalog/symbology";
import { useRasterSymbologyTarget } from "./useSymbology";
import { useJson } from "./useJson";
import { firstBasemapSymbol, type LayerSet } from "./useMapLayers";
import { useT } from "../i18n/I18n";
import { useProjectionMissing } from "./useProjectionMissing";

export interface TimeSeriesLayerProps {
  /** A collection whose items each hold one time step : a PMTiles archive, a Web Mercator COG or a small GeoParquet file. */
  collectionId: string;
  /** Time steps ahead of the current one to load in the background. Default 2. */
  prefetch?: number;
  /** Cross-fade between steps, in ms. Default 300; 0 swaps. Always 0 when the user prefers reduced motion. */
  fadeDuration?: number;
  /** Longest wait for a step to load before showing it anyway, in ms. Default 5000. */
  loadTimeout?: number;
  /** Drawn instead when the items have fewer than two distinct times. Default nothing. */
  fallback?: ReactNode;
  /** Draw the items even when there is only one time (or none): a collection whose only drawable files are on its items. */
  drawSingle?: boolean;
}

/** Paint properties that carry a layer's opacity, per layer type. */
const OPACITY_PROPS: Partial<Record<LayerSpecification["type"], string[]>> = {
  fill: ["fill-opacity"],
  line: ["line-opacity"],
  circle: ["circle-opacity", "circle-stroke-opacity"],
  raster: ["raster-opacity"],
  symbol: ["text-opacity", "icon-opacity"],
  "fill-extrusion": ["fill-extrusion-opacity"],
  heatmap: ["heatmap-opacity"],
};

interface Frame {
  time: string;
  set: LayerSet;
  /** Resolves once its sources and layers are on the map. */
  added: Promise<void>;
  removed?: boolean;
}

/** Give every source and layer of a set its own suffix, so several time steps can sit on the map at once. */
function suffixed(set: LayerSet, suffix: string): LayerSet {
  const sources: Record<string, SourceSpecification> = {};
  for (const [id, s] of Object.entries(set.sources)) sources[`${id}@${suffix}`] = s;
  const layers = set.layers.map((l) => {
    const copy = { ...l, id: `${l.id}@${suffix}` } as LayerSpecification & { source?: string };
    if ("source" in l && typeof l.source === "string") copy.source = `${l.source}@${suffix}`;
    return copy as LayerSpecification;
  });
  return { sources, layers };
}

/** Sources and layers that draw one item, or null if it has nothing drawable. */
async function itemSet(
  item: PortolanItem,
  collectionId: string,
  style: { data?: StyleSpecification; href?: string },
  ramp?: RasterRamp,
): Promise<LayerSet | null> {
  const path = renderPath({ assets: item.assets, columns: [], raw: {} } as unknown as PortolanCollection);
  const ns = namespaceFor(collectionId);
  if (path.kind === "cog") {
    // Single-band data gets the series' ramp; visual and multi-band COGs keep their own colours.
    const own = rasterRamp(path.asset);
    const use = own && ramp ? ramp : own;
    if (path.crs) return warpedLayerSet(path.asset.href, path.crs, collectionId, use);
    await colorCog(path.asset.href, use);
    return cogLayerSet(path.asset.href, collectionId, use);
  }
  if (path.kind === "none") {
    // A small GeoParquet file per step, read in the browser.
    const parquet = item.assets.find((a) => a.roles.includes("data") && isGeoParquet(a));
    if (!parquet) return null;
    const data = await readGeoParquetCached(parquet.href);
    if (style.data && style.href) {
      const prepared = prepareStyle(style.data, style.href, collectionId);
      for (const { id } of prepared.parquetSources) prepared.sources[id] = { type: "geojson", data };
      return { sources: prepared.sources, layers: prepared.layers };
    }
    const sourceId = `${ns}/geoparquet`;
    return { sources: { [sourceId]: { type: "geojson", data } }, layers: fallbackVectorLayers(sourceId, [undefined], collectionId) };
  }
  if (path.kind !== "pmtiles") return null;
  const url = `pmtiles://${path.asset.href}`;
  if (style.data && style.href) {
    // The collection's style, pointed at this item's archive.
    const prepared = prepareStyle(style.data, style.href, collectionId);
    const vector = Object.entries(prepared.sources).filter(([, s]) => s.type === "vector");
    if (vector.length === 1) prepared.sources[vector[0]![0]] = { ...vector[0]![1], url } as SourceSpecification;
    return { sources: prepared.sources, layers: prepared.layers };
  }
  const meta = (await getPMTiles(path.asset.href).getMetadata()) as { vector_layers?: { id: string }[] };
  const sourceId = `${ns}/pmtiles`;
  return {
    sources: { [sourceId]: { type: "vector", url } },
    layers: fallbackVectorLayers(
      sourceId,
      (meta.vector_layers ?? []).map((l) => l.id),
      collectionId,
    ),
  };
}

/** Wait until every source of a set has loaded its tiles for the current view, or the timeout passes. */
function whenLoaded(map: MapLibreMap, set: LayerSet, timeout: number): Promise<void> {
  const ids = Object.keys(set.sources);
  const ready = () => ids.every((id) => !map.getSource(id) || map.isSourceLoaded(id));
  if (ready()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      map.off("sourcedata", check);
      map.off("idle", done);
      resolve();
    };
    const check = () => {
      if (ready()) done();
    };
    const timer = setTimeout(done, timeout);
    map.on("sourcedata", check);
    map.on("idle", done);
  });
}

function combineFilter(layer: LayerSpecification, filter: FilterSpecification | undefined): FilterSpecification | null {
  const own = (layer as { filter?: FilterSpecification }).filter;
  return own && filter ? (["all", own, filter] as FilterSpecification) : (filter ?? own ?? null);
}

/** Show (opacity factor 0 to 1) a frame's layers, fading over `duration` ms. Layers with data-driven opacity are toggled instead. */
function showFrame(map: MapLibreMap, frame: Frame, factor: number, duration: number) {
  for (const layer of frame.set.layers) {
    if (!map.getLayer(layer.id)) continue;
    const props = OPACITY_PROPS[layer.type] ?? [];
    let faded = false;
    for (const prop of props) {
      const base = (layer.paint as Record<string, unknown> | undefined)?.[prop];
      if (base !== undefined && typeof base !== "number") continue;
      map.setPaintProperty(layer.id, `${prop}-transition` as "raster-opacity", { duration, delay: 0 } as never);
      map.setPaintProperty(layer.id, prop as "raster-opacity", (typeof base === "number" ? base : 1) * factor);
      faded = true;
    }
    if (!faded) map.setLayoutProperty(layer.id, "visibility", factor > 0 ? "visible" : "none");
  }
}

/**
 * Draws a time series collection one step at a time, following the provider's time (e.g. a TimeSlider).
 * The next steps load in the background, the current step stays until the next one has loaded, and steps cross-fade,
 * so playback reads like a loop instead of flashing blank. When its items
 * have fewer than two distinct times, it draws `fallback` instead.
 */
export function TimeSeriesLayer({
  collectionId,
  prefetch = 2,
  fadeDuration = 300,
  loadTimeout = 5000,
  fallback = null,
  drawSingle = false,
}: TimeSeriesLayerProps): ReactElement | null {
  const collection = useCollection(collectionId);
  const { map, time, timeSummary, opacity: opacities, filters, styleKeys, setRenderedLayers, setProblem, symbologyFor } = usePortolan();
  // Read through a ref: a new translate function must not rebuild the frames.
  const translate = useT();
  const tr = useRef(translate);
  useEffect(() => {
    tr.current = translate;
  }, [translate]);
  const { items, loading } = useItems(collectionId);
  const period = timeSummary?.period ?? "day";
  // Items that cover a whole period (a daily summary) aren't steps when there are finer items to step through.
  const steps = useMemo(() => stepItems(items, period), [items, period]);
  const times = useMemo(() => itemTimes(steps), [steps]);
  const styleRef = collection
    ? ((styleKeys[collectionId] ? collection.styles.find((s) => s.key === styleKeys[collectionId]) : undefined) ?? collection.styles[0])
    : undefined;
  const style = useJson<StyleSpecification>(styleRef?.href);
  const opacity = opacities[collectionId] ?? 1;
  const filter = filters[collectionId];

  const frames = useRef(new Map<string, Frame>());
  const shown = useRef<Frame | null>(null);
  /** The steps the latest render wants on the map: the current one and those coming up. */
  const wantedRef = useRef<string[]>([]);
  const settings = useRef({ opacity, filter, fade: fadeDuration, zoom: zoomRange(collection) });
  settings.current = { opacity, filter, fade: prefersReducedMotion() ? 0 : fadeDuration, zoom: zoomRange(collection) };

  const styleReady = !styleRef || !!style.data || !!style.error;
  const series = times.length > 1 || (drawSingle && items.length > 0);
  // "all" draws every item at once: a single-step collection whose items have no time.
  const step = !series ? null : times.length > 0 ? times[stepIndexAt(times, time)]! : "all";
  // One colour range for every step of a single-band COG series, so steps are comparable.
  const base = useMemo(() => itemsRamp(items), [items]);
  // The symbology in effect (Symbology panel or catalog) recolours single-band COGs; steps are redrawn with it.
  const sym = symbologyFor(collectionId);
  const symKey = JSON.stringify(sym ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ramp = useMemo(() => (base ? rasterSymbologyRamp(base, sym) : undefined), [base, symKey]);
  const stepCog = useMemo(() => {
    const at = step && step !== "all" ? itemsAt(steps, step) : items;
    for (const item of at) {
      const p = renderPath({ assets: item.assets, columns: [], raw: {} } as unknown as PortolanCollection);
      if (p.kind === "cog") return p;
    }
    return undefined;
  }, [step, steps, items]);
  useRasterSymbologyTarget(collectionId, base, stepCog?.asset.href, stepCog?.crs);
  // Steps with no projection in the catalog are drawn as Web Mercator, unless the file's own header says otherwise:
  // then nothing is drawn and the layer says why. One file speaks for the series, whose steps share a projection.
  const firstCog = useMemo(() => {
    for (const item of items) {
      const p = renderPath({ assets: item.assets, columns: [], raw: {} } as unknown as PortolanCollection);
      if (p.kind === "cog") return p;
    }
    return undefined;
  }, [items]);
  const projectionMissing = useProjectionMissing(unlistedRaster(firstCog));
  useEffect(() => {
    if (!projectionMissing) return;
    setProblem(collectionId, translate("render.projectionMissing"));
    return () => setProblem(collectionId, null);
  }, [projectionMissing, collectionId, setProblem, translate]);
  const summaryItem = step && timeSummary ? summaryItemAt(items, step, timeSummary.period, timeSummary.timeZone) : undefined;
  // Frames are keyed by time, or "summary:<item id>" for a whole-period summary.
  const current = summaryItem ? `summary:${summaryItem.id}` : step;

  // Drop every frame when the map, the items or the style change.
  useEffect(() => {
    const owned = frames.current;
    return () => {
      for (const frame of owned.values()) removeFrame(map, frame);
      owned.clear();
      shown.current = null;
      setRenderedLayers(collectionId, null);
    };
  }, [map, items, style.data, collectionId, setRenderedLayers, ramp, projectionMissing]);

  useEffect(() => {
    if (!map || !current || !styleReady || projectionMissing) return;
    let live = true;
    const index = times.indexOf(step!);
    const wanted = [current];
    for (let i = 1; i <= Math.min(prefetch, times.length - 1); i++) wanted.push(times[(index + i) % times.length]!);
    wantedRef.current = wanted;

    const frameFor = (t: string): Frame => {
      const existing = frames.current.get(t);
      if (existing) return existing;
      const summary = t.startsWith("summary:") ? items.find((i) => `summary:${i.id}` === t) : undefined;
      const suffix = summary ? `s${items.indexOf(summary)}` : t === "all" ? "all" : String(Date.parse(t));
      const members = summary ? [summary] : t === "all" ? items : itemsAt(steps, t);
      const frame: Frame = { time: t, set: { sources: {}, layers: [] }, added: Promise.resolve() };
      frame.added = Promise.all(members.map((item) => itemSet(item, collectionId, { data: style.data ?? undefined, href: styleRef?.href }, ramp)))
        .then((sets) => {
          const merged: LayerSet = { sources: {}, layers: [] };
          sets.forEach((s, i) => {
            if (!s) return;
            const own = suffixed(s, `${suffix}-${i}`);
            Object.assign(merged.sources, own.sources);
            merged.layers.push(...own.layers);
          });
          frame.set = merged;
          if (members.length > 0 && merged.layers.length === 0) setProblem(collectionId, tr.current("layer.noFiles"));
          if (frame.removed) return;
          const before = firstBasemapSymbol(map);
          for (const [id, source] of Object.entries(merged.sources)) if (!map.getSource(id)) map.addSource(id, source);
          for (const layer of merged.layers) {
            if (map.getLayer(layer.id)) continue;
            map.addLayer(narrowLayerZoom(layer, settings.current.zoom), before);
            if (layer.type !== "raster") map.setFilter(layer.id, combineFilter(layer, settings.current.filter));
          }
          // Hidden until it is the current step; MapLibre still loads its tiles.
          showFrame(map, frame, 0, 0);
        })
        .catch((e: unknown) => setProblem(collectionId, tr.current("layer.stepFailed", { step: t, message: e instanceof Error ? e.message : String(e) })));
      frames.current.set(t, frame);
      return frame;
    };

    const next = frameFor(current);
    wanted.slice(1).forEach(frameFor);

    void next.added
      .then(() => whenLoaded(map, next.set, loadTimeout))
      .then(() => {
        if (!live || next.removed) return;
        const previous = shown.current;
        const { opacity: factor, fade } = settings.current;
        if (previous !== next) {
          showFrame(map, next, factor, fade);
          if (previous) showFrame(map, previous, 0, fade);
          shown.current = next;
          setRenderedLayers(collectionId, next.set.layers);
        }
        // Remove steps that are neither shown nor coming up, once the fade has finished.
        setTimeout(() => {
          for (const [t, frame] of frames.current) {
            if (frame === shown.current || wantedRef.current.includes(t)) continue;
            removeFrame(map, frame);
            frames.current.delete(t);
          }
        }, fade + 50);
      });
    return () => {
      live = false;
    };
  }, [
    map,
    current,
    step,
    times,
    items,
    steps,
    ramp,
    prefetch,
    loadTimeout,
    styleReady,
    style.data,
    styleRef?.href,
    collectionId,
    setRenderedLayers,
    setProblem,
    projectionMissing,
  ]);

  // Follow opacity and filter changes on the shown step.
  useEffect(() => {
    if (!map || !shown.current) return;
    showFrame(map, shown.current, opacity, 0);
  }, [map, opacity]);
  useEffect(() => {
    if (!map) return;
    for (const frame of frames.current.values()) {
      for (const layer of frame.set.layers) if (layer.type !== "raster" && map.getLayer(layer.id)) map.setFilter(layer.id, combineFilter(layer, filter));
    }
  }, [map, filter]);

  if (!loading && !series) return <>{fallback}</>;
  return null;
}

function removeFrame(map: MapLibreMap | null, frame: Frame) {
  frame.removed = true;
  if (!map) return;
  try {
    for (const layer of frame.set.layers) if (map.getLayer(layer.id)) map.removeLayer(layer.id);
    for (const id of Object.keys(frame.set.sources)) if (map.getSource(id)) map.removeSource(id);
  } catch {
    // The map is already gone.
  }
}
