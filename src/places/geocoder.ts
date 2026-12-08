import type { FetchLike } from "../catalog/load";
import type { BBox } from "../catalog/types";

/** What kind of place a result is; decides how far the map zooms in. Unknown kinds are allowed. */
export type PlaceKind = "country" | "state" | "county" | "city" | "district" | "street" | "address" | "poi" | (string & {});

export interface PlaceResult {
  /** Stable within one response. */
  id: string;
  /** Main line, e.g. "1600 Pennsylvania Ave NW" or "Olympia". */
  name: string;
  /** Second line, e.g. "Washington, DC, United States". */
  detail?: string;
  kind?: PlaceKind;
  /** [longitude, latitude]. */
  point: [number, number];
  /** [west, south, east, north], when the place has an extent. */
  bbox?: BBox;
}

export interface GeocodeOptions {
  /** Bias results towards this point, usually the map's centre: [longitude, latitude]. */
  near?: [number, number];
  /** Only return results inside this box: [west, south, east, north]. */
  bbox?: BBox;
  /** Most results wanted. */
  limit?: number;
  signal?: AbortSignal;
}

/** Turns text into places. Implement this to use any geocoding service. */
export interface Geocoder {
  search: (query: string, options: GeocodeOptions) => Promise<PlaceResult[]>;
  /** Credit shown under the results, as the service's terms require. */
  attribution?: string;
}

export interface PhotonOptions {
  /** Photon API endpoint. Default the public instance, https://photon.komoot.io/api/ (fair use; self-host for heavy traffic). */
  url?: string;
  /** Preferred language for names: "en", "de", "fr" or "it" on the public instance. */
  lang?: string;
  /** Always restrict to this box (e.g. your country), in addition to any box a search passes. */
  bbox?: BBox;
  fetch?: FetchLike;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, unknown>;
}

const PHOTON_KINDS: Record<string, PlaceKind> = {
  house: "address",
  street: "street",
  locality: "district",
  district: "district",
  city: "city",
  county: "county",
  state: "state",
  country: "country",
  other: "poi",
};

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v : undefined;
}

function intersect(a: BBox | undefined, b: BBox | undefined): BBox | undefined {
  if (!a) return b;
  if (!b) return a;
  return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
}

/** Map a Photon GeoJSON feature to a PlaceResult. Exported for tests and custom Photon setups. */
export function parsePhotonFeature(f: PhotonFeature, index: number): PlaceResult | null {
  const p = f.properties ?? {};
  const c = f.geometry?.coordinates;
  if (!Array.isArray(c) || c.length < 2) return null;
  const kind = PHOTON_KINDS[str(p.type) ?? ""] ?? str(p.type);
  const street = [str(p.housenumber), str(p.street)].filter(Boolean).join(" ");
  const name = str(p.name) ?? (street || undefined) ?? str(p.city) ?? "Unnamed place";
  const parts = [str(p.name) && street ? street : undefined, str(p.district), str(p.city), str(p.county), str(p.state), str(p.country)];
  const detail = parts.filter((x, i, all): x is string => !!x && x !== name && all.indexOf(x) === i).join(", ");
  // Photon's extent is [minLon, maxLat, maxLon, minLat].
  const e = Array.isArray(p.extent) && p.extent.length === 4 ? (p.extent as number[]).map(Number) : undefined;
  return {
    id: `${str(p.osm_type) ?? "x"}${String(p.osm_id ?? index)}`,
    name,
    detail: detail || undefined,
    kind,
    point: [Number(c[0]), Number(c[1])],
    bbox: e && e.every(Number.isFinite) ? [e[0]!, e[3]!, e[2]!, e[1]!] : undefined,
  };
}

/** A geocoder backed by Photon (OpenStreetMap data, by komoot). Queries go to the Photon server you point it at. */
export function photonGeocoder(options: PhotonOptions = {}): Geocoder {
  const url = options.url ?? "https://photon.komoot.io/api/";
  return {
    attribution: "Search by Photon · © OpenStreetMap contributors",
    async search(query, { near, bbox, limit = 6, signal }) {
      const params = new URLSearchParams({ q: query, limit: String(limit) });
      if (options.lang) params.set("lang", options.lang);
      if (near) {
        params.set("lon", near[0].toFixed(5));
        params.set("lat", near[1].toFixed(5));
      }
      const box = intersect(options.bbox, bbox);
      if (box) params.set("bbox", box.map((n) => n.toFixed(5)).join(","));
      const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
      const res = await doFetch(`${url}?${params}`, { signal, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`Place search failed: HTTP ${res.status}`);
      const json = (await res.json()) as { features?: PhotonFeature[] };
      return (json.features ?? []).map(parsePhotonFeature).filter((r): r is PlaceResult => r !== null);
    },
  };
}

/** How far to zoom for each kind of place when it has no extent. */
export const PLACE_ZOOM: Record<string, number> = {
  country: 4,
  state: 6,
  county: 9,
  city: 11,
  district: 13,
  street: 16,
  address: 17,
  poi: 16,
};
