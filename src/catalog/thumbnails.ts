import type { StyleSpecification } from "maplibre-gl";
import { getPMTiles, registerProtocols } from "../protocols";
import { applyJoin, setJoinedStep } from "../components/useTableJoin";
import type { LayerSet } from "../components/useMapLayers";
import { itemsRamp, rasterRamp } from "./colormap";
import { colorWarped, warpCog } from "./reproject";
import type { FetchLike } from "./load";
import { decodeRasterFrame, rampRGBA, type RasterFrame } from "./rasterFrames";
import type { RasterRamp } from "./colormap";
import { isCOG, renderPath } from "./render";
import { fallbackVectorLayers } from "./style";
import { autoJoinColor, joinFromCollection, loadJoinTable } from "./table";
import { itemTimes, stepItems, toInstant } from "./time";
import { decodeWindFrame, windDrawable, windOf, windRamp } from "./wind";
import type { BBox, PortolanCollection, PortolanItem } from "./types";
import { readThumbnail, writeThumbnail } from "./thumbnailStore";

export interface ThumbnailOptions {
  /** Pixel size of the image. Default 480 × 320 (3:2, the gallery card shape). */
  width?: number;
  height?: number;
  /** Look up another collection (for a `regolith:join` drawn through another collection's tiles). */
  getCollection?: (id: string) => PortolanCollection | undefined;
  /** Load a collection's items (for item-only raster series). */
  getItems?: (id: string) => Promise<PortolanItem[]>;
  fetch?: FetchLike;
}

const BACKGROUND = "#eef2f6";
const cache = new Map<string, Promise<string | null>>();
/** Finished renders, readable synchronously so a card that mounts again paints its image at once. */
const done = new Map<string, string | null>();

function thumbnailKey(collection: PortolanCollection, options: Pick<ThumbnailOptions, "width" | "height">): string {
  return `${collection.url ?? collection.id}@${options.width ?? 480}x${options.height ?? 320}`;
}

/**
 * The finished result of `autoThumbnail` for this collection and size: a data URL, null when nothing could be drawn,
 * or undefined while it hasn't been drawn yet.
 */
export function peekThumbnail(collection: PortolanCollection, options: Pick<ThumbnailOptions, "width" | "height"> = {}): string | null | undefined {
  const key = thumbnailKey(collection, options);
  if (done.has(key)) return done.get(key);
  // One kept from an earlier visit (see thumbnailStore), even if it is due to be drawn again: it shows meanwhile.
  return readThumbnail(key, collection)?.url;
}

/** Run renders one at a time: each needs its own WebGL context, and browsers allow only a few. */
let queue: Promise<unknown> = Promise.resolve();
function queued<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

function rgbaToDataUrl(width: number, height: number, rgba: Uint8ClampedArray, outW: number, outH: number): string | null {
  if (typeof document === "undefined") return null;
  const src = document.createElement("canvas");
  src.width = width;
  src.height = height;
  const ctx = src.getContext("2d");
  if (!ctx) return null;
  ctx.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  // Fill the thumbnail, cropping the frame's longer side, as a photo fills a card; nodata shows the light background.
  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const o = out.getContext("2d")!;
  o.fillStyle = BACKGROUND;
  o.fillRect(0, 0, outW, outH);
  const scale = Math.max(outW / width, outH / height);
  const w = width * scale;
  const h = height * scale;
  o.imageSmoothingQuality = "high";
  o.drawImage(src, (outW - w) / 2, (outH - h) / 2, w, h);
  return encode(out);
}

/**
 * WebP is a fifth the size of PNG for these opaque map images, so more of them fit the between-visits cache. A browser
 * that can't encode WebP returns PNG, as the canvas spec says.
 */
function encode(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/webp", 0.9);
}

/** The latest step of a dated series (the only one when undated). */
function latestStep(steps: PortolanItem[]): PortolanItem | undefined {
  const times = itemTimes(steps);
  const last = times[times.length - 1];
  return steps.find((i) => toInstant(i.start) === last) ?? steps[0];
}

/** Thumbnails are small: read a fine grid (2 km) from an overview about this wide. */
const THUMB_READ_WIDTH = 640;

/** A single-band raster series: colour its latest frame with the series' ramp. */
async function rasterThumbnail(items: PortolanItem[], options: ThumbnailOptions): Promise<string | null> {
  const steps = stepItems(items, "day");
  const ramp = itemsRamp(steps);
  if (!ramp) return null;
  const latest = latestStep(steps);
  const asset = latest?.assets.find((a) => a.roles.includes("data") && isCOG(a)) ?? latest?.assets.find(isCOG);
  if (!asset) return null;
  const frame = await decodeRasterFrame(asset.href, ramp, options.fetch, undefined, THUMB_READ_WIDTH);
  return frameThumbnail(frame, ramp, options);
}

/**
 * Wind (`regolith:wind`): wind speed from u and v at the latest step, in the layer's field colours (turbo unless the
 * collection names a colormap). Overlay-style wind has no colours of its own on the map, so speed is what it shows.
 */
async function windThumbnail(collection: PortolanCollection, items: PortolanItem[], options: ThumbnailOptions): Promise<string | null> {
  const spec = windOf(collection);
  const steps = stepItems(items, "day");
  if (!spec || !windDrawable(spec, steps)) return null;
  const speed = { ...spec, color: undefined, style: "field" as const };
  const ramp = windRamp(speed, steps);
  const latest = latestStep(steps);
  if (!ramp || !latest) return null;
  const { field } = await decodeWindFrame(latest, speed, ramp, options.fetch);
  return field ? frameThumbnail(field, ramp, options) : null;
}

function frameThumbnail(frame: RasterFrame, ramp: RasterRamp, options: ThumbnailOptions): string | null {
  const lut = rampRGBA(ramp);
  const rgba = new Uint8ClampedArray(frame.width * frame.height * 4);
  for (let i = 0; i < frame.width * frame.height; i++) {
    const cover = frame.data[i * 2 + 1]!;
    if (!cover) continue;
    const level = frame.data[i * 2]!;
    rgba.set(lut.subarray(level * 4, level * 4 + 3), i * 4);
    rgba[i * 4 + 3] = 255;
  }
  return rgbaToDataUrl(frame.width, frame.height, rgba, options.width ?? 480, options.height ?? 320);
}

/** Draw vector tiles (optionally coloured by a join) on an off-screen map fitted to the bounds, and capture it. */
async function vectorThumbnail(pmtilesUrl: string, bbox: BBox, collection: PortolanCollection, options: ThumbnailOptions): Promise<string | null> {
  if (typeof document === "undefined") return null;
  const maplibre = await import("maplibre-gl");
  registerProtocols();
  const archive = getPMTiles(pmtilesUrl);
  const meta = (await archive.getMetadata()) as { vector_layers?: { id: string }[] };
  const { minZoom } = await archive.getHeader();
  const sourceId = "thumb/pmtiles";
  let set: LayerSet = {
    sources: { [sourceId]: { type: "vector", url: `pmtiles://${pmtilesUrl}` } },
    layers: fallbackVectorLayers(
      sourceId,
      (meta.vector_layers ?? []).map((l) => l.id),
      collection.id,
    ),
  };
  const found = joinFromCollection(collection);
  let join = found?.join;
  const table = join ? await loadJoinTable(join).catch(() => null) : null;
  if (join && table) {
    join = { ...join, color: join.color ?? autoJoinColor(join, table) };
    set = applyJoin(set, join);
  } else {
    join = undefined;
  }
  const width = options.width ?? 480;
  const height = options.height ?? 320;
  return queued(async () => {
    const container = document.createElement("div");
    container.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px;`;
    container.setAttribute("aria-hidden", "true");
    document.body.appendChild(container);
    const style: StyleSpecification = {
      version: 8,
      sources: set.sources,
      layers: [{ id: "thumb/background", type: "background", paint: { "background-color": BACKGROUND } }, ...set.layers],
    };
    const map = new maplibre.Map({
      container,
      style,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: 1,
      canvasContextAttributes: { preserveDrawingBuffer: true },
      bounds: [bbox[0], bbox[1], bbox[2], bbox[3]],
      fitBoundsOptions: { padding: 12 },
    });
    // Fine data (blocks, buildings) often has no tiles at the zoom that fits a whole state: show a crop at the
    // archive's first zoom instead, centred on the extent.
    if (map.getZoom() < minZoom) map.jumpTo({ zoom: minZoom, center: [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2] });
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timed out")), 15000);
        map.once("load", () => {
          if (join && table) setJoinedStep(map, set, join, table, table.times[table.times.length - 1] ?? "");
          map.once("idle", () => {
            clearTimeout(timer);
            resolve();
          });
          map.triggerRepaint();
        });
        map.once("error", (e) => {
          clearTimeout(timer);
          reject(e.error ?? new Error("map error"));
        });
      });
      return encode(map.getCanvas());
    } finally {
      map.remove();
      container.remove();
    }
  });
}

/**
 * Make a thumbnail for a collection that has none, from its data: a single-band raster series' latest frame in its
 * colours, or its vector tiles (coloured by a `regolith:join` when it has one) fitted to their extent. Resolves to a
 * data URL (WebP where the browser can encode it, else PNG), or null when there is nothing suitable. Results are cached
 * per collection URL, and kept in the browser between visits (configureThumbnailCache).
 */
export function autoThumbnail(collection: PortolanCollection, options: ThumbnailOptions = {}): Promise<string | null> {
  const key = thumbnailKey(collection, options);
  let p = cache.get(key);
  if (!p) {
    const kept = readThumbnail(key, collection);
    if (kept && !kept.stale) {
      done.set(key, kept.url);
      p = Promise.resolve(kept.url);
    } else {
      p = makeThumbnail(collection, options)
        .catch(() => null)
        // A failed redraw of a kept thumbnail (offline, a data file mid-push) keeps showing the one we have.
        .then((url) => url ?? kept?.url ?? null)
        .then((url) => {
          done.set(key, url);
          if (url && url !== kept?.url) writeThumbnail(key, collection, url);
          return url;
        });
    }
    cache.set(key, p);
  }
  return p;
}

async function makeThumbnail(collection: PortolanCollection, options: ThumbnailOptions): Promise<string | null> {
  const path = renderPath(collection, options.getCollection);
  if (path.kind === "join") {
    const target = options.getCollection?.(path.tilesFrom);
    const tiles = target ? renderPath(target) : undefined;
    const bbox = target?.bbox ?? collection.bbox;
    if (target && tiles?.kind === "pmtiles" && bbox) return vectorThumbnail(tiles.asset.href, bbox, collection, options);
    return null;
  }
  if (path.kind === "pmtiles" && collection.bbox) return vectorThumbnail(path.asset.href, collection.bbox, collection, options);
  if (windOf(collection) && options.getItems) return windThumbnail(collection, await options.getItems(collection.id), options);
  if (path.kind === "items" && options.getItems) return rasterThumbnail(await options.getItems(collection.id), options);
  if (path.kind === "cog" && path.crs) {
    // Another projection: warp a small overview and colour it as the map does.
    const warped = await warpCog(path.asset.href, path.crs, { readWidth: THUMB_READ_WIDTH });
    const rgba = colorWarped(warped.source, warped.indices, rasterRamp(path.asset));
    return rgbaToDataUrl(warped.grid.width, warped.grid.height, rgba, options.width ?? 480, options.height ?? 320);
  }
  if (path.kind === "cog") {
    const items: PortolanItem[] = [{ id: collection.id, start: undefined, assets: [path.asset], raw: {} } as unknown as PortolanItem];
    return rasterThumbnail(items, options);
  }
  return null;
}
