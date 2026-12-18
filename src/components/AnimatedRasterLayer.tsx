import type { LayerSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { itemsRamp, rasterRamp, type RasterRamp } from "../catalog/colormap";
import { decodeRasterFrame, rampRGBA, type RasterFrame } from "../catalog/rasterFrames";
import { isCOG, renderPath } from "../catalog/render";
import { LAYER_META_KEY, namespaceFor, RAMP_META_KEY } from "../catalog/style";
import { itemTimes, stepIndexAt, stepItems, toInstant } from "../catalog/time";
import { displayLUT, rasterSymbologyRamp } from "../catalog/symbology";
import { useRasterSymbologyTarget } from "./useSymbology";
import type { PortolanCollection, PortolanItem } from "../catalog/types";
import { zoomRange } from "../catalog/zoom";
import { useCollection, useItems, usePortolan } from "../context/PortolanContext";
import { AnimatedRasterGL, DETAIL_SLACK } from "./animatedRaster";
import { firstBasemapSymbol } from "./useMapLayers";
import { useFramePlayer } from "./useFramePlayer";

export interface AnimatedRasterLayerProps {
  /** The id of the catalog collection to use. */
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
  // The animated layer draws Web Mercator frames only; other projections step through TimeSeriesLayer, warped.
  return path.kind === "cog" && !path.crs && isCOG(path.asset) && rasterRamp(path.asset) ? path.asset : undefined;
}

/**
 * Device pixels across the screen gives a grid spanning `bbox` (lon/lat) at the map's zoom: how much of a fine grid is
 * worth decoding. Undefined without a map or a box.
 */
export function gridScreenWidth(bbox: readonly number[] | undefined, zoom: number, pixelRatio: number): number | undefined {
  if (!bbox || bbox.length < 4) return undefined;
  const span = (bbox[2]! - bbox[0]!) / 360;
  return span > 0 ? Math.ceil(span * 512 * 2 ** zoom * pixelRatio) : undefined;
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
  const { map, timeSummary, opacity, fetch, setRenderedLayers, setLayerLoading, symbologyFor, time } = usePortolan();
  const { items, loading } = useItems(collectionId);
  const steps = useMemo(() => stepItems(items, timeSummary?.period ?? "day"), [items, timeSummary]);
  const times = useMemo(() => itemTimes(steps), [steps]);
  const byTime = useMemo(() => frameHrefs(steps), [steps]);
  const ramp = useMemo<RasterRamp | undefined>(() => itemsRamp(steps), [steps]);
  const drawable = !loading && ramp !== undefined && byTime.size > 0 && byTime.size === steps.length;
  // Frames are decoded against the catalog's ramp; the symbology only changes the colour lookup, so restyling is instant.
  const sym = symbologyFor(collectionId);
  const display = useMemo(() => (ramp ? rasterSymbologyRamp(ramp, sym) : undefined), [ramp, sym]);
  const displayKey = display ? JSON.stringify(display) : "";
  useRasterSymbologyTarget(collectionId, drawable ? ramp : undefined, times.length ? byTime.get(times[stepIndexAt(times, time)]!) : undefined);
  const [failed, setFailed] = useState<string | null>(null);
  const layer = useRef<AnimatedRasterGL | null>(null);
  const id = `${namespaceFor(collectionId)}/animated`;
  // How many pixels across the screen needs, rounded up to 256 so small zooms don't re-read anything. A fine grid (2 km)
  // is read from a smaller overview while the whole country is in view, and again in full once you zoom in.
  const [detail, setDetail] = useState(0);
  useEffect(() => {
    if (!map) return;
    const update = () => {
      const px = gridScreenWidth(collection?.bbox, map.getZoom(), window.devicePixelRatio || 1) ?? 0;
      const rounded = Math.ceil(px / 256) * 256;
      setDetail(rounded);
      if (layer.current) layer.current.detail = rounded;
    };
    update();
    map.on("zoomend", update);
    return () => {
      map.off("zoomend", update);
    };
  }, [map, collection]);

  const player = useFramePlayer<RasterFrame>({
    collectionId,
    target: layer,
    times,
    drawable: drawable && !failed,
    decode: (key) => decodeRasterFrame(byTime.get(key)!, ramp!, fetch, undefined, detail ? detail * DETAIL_SLACK : undefined),
    onFailed: setFailed,
    prefetch,
    jumpDuration,
    deps: [map, failed, detail],
  });

  // Add the custom layer while drawable.
  useEffect(() => {
    if (!map || !drawable || !ramp || failed) return;
    const gl = new AnimatedRasterGL(id, rampRGBA(ramp));
    layer.current = gl;
    gl.range = zoomRange(collection);
    gl.detail = detail;
    map.addLayer(gl, firstBasemapSymbol(map));
    player.attach(gl);
    // A stand-in spec so the legend shows the ramp and the draw order includes the layer.
    setRenderedLayers(collectionId, [
      { id, type: "raster", source: id, metadata: { [LAYER_META_KEY]: collectionId, [RAMP_META_KEY]: ramp } } as LayerSpecification,
    ]);
    return () => {
      setRenderedLayers(collectionId, null);
      player.attach(null);
      if (layer.current === gl) layer.current = null;
      try {
        if (map.getLayer(id)) map.removeLayer(id);
      } catch {
        // The map is already gone.
      }
    };
    // player.attach only touches refs and a counter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, drawable, ramp, failed, id, collection, collectionId, setRenderedLayers]);

  useEffect(() => layer.current?.setOpacity(opacity[collectionId] ?? 1), [opacity, collectionId, drawable, map]);

  // Follow the symbology: swap the colour lookup and tell the legend.
  useEffect(() => {
    const gl = layer.current;
    if (!gl || !ramp || !display) return;
    gl.setRamp(displayLUT(display, ramp));
    setRenderedLayers(collectionId, [
      { id, type: "raster", source: id, metadata: { [LAYER_META_KEY]: collectionId, [RAMP_META_KEY]: display } } as LayerSpecification,
    ]);
    // display is compared by value through displayKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayKey, ramp, drawable, failed, map, id, collection, collectionId, setRenderedLayers]);

  // Loading until the items are in.
  useEffect(() => {
    if (loading) setLayerLoading(collectionId, true);
    return () => setLayerLoading(collectionId, false);
  }, [loading, collectionId, setLayerLoading]);

  if (loading) return null;
  if (!drawable || failed) return <>{fallback}</>;
  return null;
}
