import { parseItem, type FetchLike } from "./load";
import type { PortolanCollection, PortolanItem } from "./types";

type Json = Record<string, unknown>;

const PARQUET = /parquet/i;

/**
 * The collection's stac-geoparquet copy of its items, if it publishes one: Portolan registers it as an asset with role
 * `collection-mirror` (key `geoparquet-items`); older Portolan used a link with rel `items` and a Parquet type.
 */
export function itemsMirrorUrl(collection: PortolanCollection): string | undefined {
  const asset =
    collection.assets.find((a) => a.roles.includes("collection-mirror") && (!a.type || PARQUET.test(a.type))) ??
    collection.assets.find((a) => a.key === "geoparquet-items");
  if (asset) return asset.href;
  const links = Array.isArray(collection.raw.links) ? (collection.raw.links as Json[]) : [];
  const link = links.find((l) => l.rel === "items" && PARQUET.test(String(l.type ?? "")) && typeof l.href === "string");
  return link ? new URL(link.href as string, collection.url).href : undefined;
}

const NOT_PROPERTIES = new Set(["id", "type", "stac_version", "stac_extensions", "bbox", "geometry", "assets", "links", "collection"]);

function plain(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === "object" && !(value instanceof Uint8Array)) {
    return Object.fromEntries(Object.entries(value as Json).flatMap(([k, v]) => (v === null || v === undefined ? [] : [[k, plain(v)]])));
  }
  return value;
}

function parsed(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/**
 * Where an item's own JSON lives, which its relative asset hrefs are resolved against: the collection's `item` link
 * whose title (or file name) is the item id, else Portolan's layout `<collection dir>/<id>/<id>.json`.
 */
function itemJsonUrl(collection: PortolanCollection, id: string): string {
  const links = Array.isArray(collection.raw.links) ? (collection.raw.links as Json[]) : [];
  const titled = links.find((l) => l.rel === "item" && typeof l.href === "string" && l.title === id);
  if (titled) return new URL(titled.href as string, collection.url).href;
  // Item links, the collection's own and those found in its subcatalogs, are already absolute.
  const named = collection.itemLinks.find((href) => href.endsWith(`/${id}.json`) || href.replace(/\/?[^/]*$/, "").endsWith(`/${id}`));
  return named ?? new URL(`./${id}/${id}.json`, collection.url).href;
}

/** One stac-geoparquet row as a PortolanItem. Struct columns may arrive as objects or as JSON text. */
export function itemFromRow(row: Json, collection: PortolanCollection): PortolanItem | undefined {
  const id = typeof row.id === "string" ? row.id : undefined;
  if (!id) return undefined;
  const properties: Json = {};
  for (const [k, v] of Object.entries(row)) if (!NOT_PROPERTIES.has(k) && v !== null && v !== undefined) properties[k] = plain(parsed(v));
  const rawBox = plain(parsed(row.bbox));
  const bbox = Array.isArray(rawBox)
    ? rawBox
    : rawBox && typeof rawBox === "object"
      ? [(rawBox as Json).xmin, (rawBox as Json).ymin, (rawBox as Json).xmax, (rawBox as Json).ymax]
      : undefined;
  const json: Json = {
    type: "Feature",
    id,
    bbox: bbox?.every((n) => typeof n === "number") ? bbox : undefined,
    properties,
    assets: plain(parsed(row.assets)) ?? {},
    links: plain(parsed(row.links)) ?? [],
  };
  return parseItem(json, itemJsonUrl(collection, id));
}

/**
 * Read a collection's items from its stac-geoparquet mirror in one request (instead of one request per item JSON).
 * Returns undefined when the collection has no mirror or it can't be read, so callers fall back to the item JSONs.
 */
export async function loadItemsFromMirror(collection: PortolanCollection, fetchFn: FetchLike, init?: RequestInit): Promise<PortolanItem[] | undefined> {
  const url = itemsMirrorUrl(collection);
  if (!url) return undefined;
  try {
    const response = await fetchFn(url, init);
    if (!response.ok) return undefined;
    const file = await response.arrayBuffer();
    const [{ parquetReadObjects }, { compressors }] = await Promise.all([import("hyparquet"), import("hyparquet-compressors")]);
    const rows = (await parquetReadObjects({ file, compressors, columns: undefined })) as Json[];
    const items = rows.flatMap((r) => itemFromRow(r, collection) ?? []);
    return items.length ? items : undefined;
  } catch {
    return undefined;
  }
}
