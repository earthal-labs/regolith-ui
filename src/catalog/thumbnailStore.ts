import type { PortolanCollection } from "./types";

/**
 * Drawn thumbnails kept in the browser between visits, so a reload paints every card at once instead of reading the
 * data again (a COG overview or a few vector tiles per card). Entries are keyed by collection URL and size, and carry a
 * fingerprint of the collection's JSON: an edit or a push that changes the collection draws a new one. An entry older
 * than `maxAgeHours` is still shown while a fresh one is drawn behind it (series data changes without the collection).
 */
export interface ThumbnailCacheOptions {
  /** Keep drawn thumbnails between visits. Default true. */
  enabled?: boolean;
  /** After this long an entry is redrawn (it still shows meanwhile). Default 6. */
  maxAgeHours?: number;
  /**
   * Which collections may be kept. Default: all. Return false for data that not everyone on this device may see (a
   * restricted dataset), since browser storage outlives a sign-out.
   */
  keep?: (collection: PortolanCollection) => boolean;
}

export interface StoredThumbnail {
  url: string;
  /** The entry is older than maxAgeHours: show it, but draw again. */
  stale: boolean;
}

const PREFIX = "regolith-ui:thumbnail:";
/** About 1.5 MB of the origin's 5 MB of localStorage, whatever the entries' sizes. */
const BUDGET_CHARS = 1_500_000;

let settings: Required<ThumbnailCacheOptions> = { enabled: true, maxAgeHours: 6, keep: () => true };

/** Turn the between-visits thumbnail cache on or off, or limit what it keeps. Call before the first card renders. */
export function configureThumbnailCache(options: ThumbnailCacheOptions): void {
  settings = { ...settings, ...options };
}

/** Forget every kept thumbnail (e.g. on sign-out, alongside anything else the app keeps). */
export function clearThumbnailCache(): void {
  const storage = store();
  if (!storage) return;
  for (const key of ownKeys(storage)) storage.removeItem(key);
}

function store(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // storage switched off: reading the property throws in some browsers
  }
}

function ownKeys(storage: Storage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(PREFIX)) keys.push(k);
  }
  return keys;
}

/** FNV-1a over the collection's JSON: cheap, and any change to its assets, styles or extent changes it. */
export function fingerprint(collection: PortolanCollection): string {
  const text = JSON.stringify(collection.raw ?? {});
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

interface Entry {
  v: string;
  at: number;
  url: string;
}

function parse(raw: string | null): Entry | null {
  if (!raw) return null;
  try {
    const e = JSON.parse(raw) as Partial<Entry>;
    return typeof e.v === "string" && typeof e.at === "number" && typeof e.url === "string" && e.url.startsWith("data:image/") ? (e as Entry) : null;
  } catch {
    return null;
  }
}

export function readThumbnail(key: string, collection: PortolanCollection, now = Date.now()): StoredThumbnail | null {
  const storage = settings.enabled && settings.keep(collection) ? store() : null;
  if (!storage) return null;
  let entry: Entry | null;
  try {
    entry = parse(storage.getItem(PREFIX + key));
  } catch {
    return null;
  }
  if (!entry || entry.v !== fingerprint(collection)) return null;
  return { url: entry.url, stale: now - entry.at > settings.maxAgeHours * 3_600_000 };
}

export function writeThumbnail(key: string, collection: PortolanCollection, url: string, now = Date.now()): void {
  const storage = settings.enabled && settings.keep(collection) ? store() : null;
  if (!storage || !url.startsWith("data:image/") || url.length > BUDGET_CHARS / 4) return;
  const value = JSON.stringify({ v: fingerprint(collection), at: now, url } satisfies Entry);
  // Oldest first out, until this one fits the budget and the browser's quota.
  const others = ownKeys(storage)
    .filter((k) => k !== PREFIX + key)
    .map((k) => {
      const raw = storage.getItem(k);
      return { k, size: raw?.length ?? 0, at: parse(raw)?.at ?? 0 };
    })
    .sort((a, b) => a.at - b.at);
  let used = others.reduce((sum, o) => sum + o.size, 0);
  while (others.length && used + value.length > BUDGET_CHARS) {
    const o = others.shift()!;
    storage.removeItem(o.k);
    used -= o.size;
  }
  for (;;) {
    try {
      storage.setItem(PREFIX + key, value);
      return;
    } catch {
      const o = others.shift();
      if (!o) return; // full of someone else's data: go without
      storage.removeItem(o.k);
    }
  }
}
