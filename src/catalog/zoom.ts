import type { LayerSpecification } from "maplibre-gl";

/** Zooms a collection draws at, from `regolith:zoom`: `min` inclusive, `max` exclusive, as MapLibre layers use them. */
export interface ZoomRange {
  min?: number;
  max?: number;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** A collection's `regolith:zoom` range ({} when it has none). */
export function zoomRange(collection: { raw: Record<string, unknown> } | undefined): ZoomRange {
  const raw = collection?.raw["regolith:zoom"];
  if (!raw || typeof raw !== "object") return {};
  const { min, max } = raw as Record<string, unknown>;
  return { min: num(min), max: num(max) };
}

export function inZoomRange(zoom: number, range: ZoomRange): boolean {
  return (range.min === undefined || zoom >= range.min) && (range.max === undefined || zoom < range.max);
}

/** A layer's own min/max zoom narrowed to a collection's range. */
export function narrowLayerZoom<T extends LayerSpecification>(layer: T, range: ZoomRange): T {
  if (range.min === undefined && range.max === undefined) return layer;
  const minzoom = Math.max(layer.minzoom ?? 0, range.min ?? 0);
  const maxzoom = Math.min(layer.maxzoom ?? 24, range.max ?? 24);
  return { ...layer, ...(minzoom > 0 ? { minzoom } : {}), ...(maxzoom < 24 ? { maxzoom } : {}) };
}

/** How a time series animates, from `regolith:animate` (`true`, or `{ "interval": ms }`). */
export interface AnimationSpec {
  /** Milliseconds per step. Default 200 (five steps a second). */
  interval: number;
}

export function animationOf(collection: { raw: Record<string, unknown> } | undefined): AnimationSpec | undefined {
  const raw = collection?.raw["regolith:animate"];
  if (raw === true) return { interval: 200 };
  if (raw && typeof raw === "object") return { interval: num((raw as Record<string, unknown>).interval) ?? 200 };
  return undefined;
}
