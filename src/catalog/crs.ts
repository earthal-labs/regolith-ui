import type { PortolanAsset } from "./types";

/** A coordinate reference system the browser can project: a PROJ string, WKT, or a PROJJSON object. */
export type CrsDefinition = string | Record<string, unknown>;

/** Converts between lon/lat (WGS 84) and a CRS. `forward` goes lon/lat to the CRS, `inverse` back. */
export interface CrsConverter {
  forward(lonLat: [number, number]): [number, number];
  inverse(xy: [number, number]): [number, number];
}

const TOWGS84_0 = "+towgs84=0,0,0,0,0,0,0";

/** Common projected and geographic systems, by EPSG code, so the browser needs no lookup service. */
const KNOWN: Record<number, string> = {
  4326: "+proj=longlat +datum=WGS84 +no_defs",
  4269: "+proj=longlat +datum=NAD83 +no_defs",
  4258: `+proj=longlat +ellps=GRS80 ${TOWGS84_0} +no_defs`,
  3395: "+proj=merc +lon_0=0 +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs",
  // Europe
  3035: `+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 ${TOWGS84_0} +units=m +no_defs`,
  2056:
    "+proj=somerc +lat_0=46.9524055555556 +lon_0=7.43958333333333 +k_0=1 +x_0=2600000 +y_0=1200000 +ellps=bessel " +
    "+towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs",
  21781:
    "+proj=somerc +lat_0=46.9524055555556 +lon_0=7.43958333333333 +k_0=1 +x_0=600000 +y_0=200000 +ellps=bessel " +
    "+towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs",
  27700:
    "+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy " +
    "+towgs84=446.448,-125.157,542.06,0.15,0.247,0.842,-20.489 +units=m +no_defs",
  2154: `+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 ${TOWGS84_0} +units=m +no_defs`,
  28992:
    "+proj=sterea +lat_0=52.1561605555556 +lon_0=5.38763888888889 +k=0.9999079 +x_0=155000 +y_0=463000 +ellps=bessel " +
    "+towgs84=565.4171,50.3319,465.5524,1.9342,-1.6677,9.1019,4.0725 +units=m +no_defs",
  3006: `+proj=utm +zone=33 +ellps=GRS80 ${TOWGS84_0} +units=m +no_defs`,
  31287:
    "+proj=lcc +lat_0=47.5 +lon_0=13.3333333333333 +lat_1=49 +lat_2=46 +x_0=400000 +y_0=400000 +ellps=bessel +towgs84=577.326,90.129,463.919,5.137,1.474,5.297,2.4232 +units=m +no_defs",
  // North America, Oceania
  5070: "+proj=aea +lat_0=23 +lon_0=-96 +lat_1=29.5 +lat_2=45.5 +x_0=0 +y_0=0 +datum=NAD83 +units=m +no_defs",
  3338: "+proj=aea +lat_0=50 +lon_0=-154 +lat_1=55 +lat_2=65 +x_0=0 +y_0=0 +datum=NAD83 +units=m +no_defs",
  2193: `+proj=tmerc +lat_0=0 +lon_0=173 +k=0.9996 +x_0=1600000 +y_0=10000000 +ellps=GRS80 ${TOWGS84_0} +units=m +no_defs`,
  3577: `+proj=aea +lat_0=0 +lon_0=132 +lat_1=-18 +lat_2=-36 +x_0=0 +y_0=0 +ellps=GRS80 ${TOWGS84_0} +units=m +no_defs`,
};

/** EPSG codes that are already Web Mercator: drawn as they are, without reprojection. */
export const WEB_MERCATOR_CODES = new Set([3857, 900913, 3785, 102100]);

/** The EPSG number in a code such as `EPSG:2056` (or a bare number). */
export function epsgNumber(code: string | number | undefined): number | undefined {
  if (typeof code === "number") return Number.isInteger(code) && code > 0 ? code : undefined;
  const m = /^\s*EPSG:{1,2}(\d+)\s*$/i.exec(code ?? "") ?? /^\s*(\d+)\s*$/.exec(code ?? "");
  return m ? Number(m[1]) : undefined;
}

/** A built-in definition for an EPSG code: the table above plus the UTM zones on WGS 84, NAD83 and ETRS89. */
export function knownCrs(code: string | number | undefined): string | undefined {
  if (typeof code === "string" && /^OGC:CRS84$/i.test(code.trim())) return KNOWN[4326];
  const n = epsgNumber(code);
  if (n === undefined) return undefined;
  if (KNOWN[n]) return KNOWN[n];
  const zone = n % 100;
  if (zone >= 1 && zone <= 60) {
    if (n - zone === 32600) return `+proj=utm +zone=${zone} +datum=WGS84 +units=m +no_defs`;
    if (n - zone === 32700) return `+proj=utm +zone=${zone} +south +datum=WGS84 +units=m +no_defs`;
    if (n - zone === 26900) return `+proj=utm +zone=${zone} +datum=NAD83 +units=m +no_defs`;
    if (n - zone === 25800) return `+proj=utm +zone=${zone} +ellps=GRS80 ${TOWGS84_0} +units=m +no_defs`;
  }
  return undefined;
}

/**
 * How to project an asset that is not Web Mercator, from its STAC projection fields: `proj:projjson`, then a built-in
 * definition for `proj:code` (or `proj:epsg`), then `proj:wkt2`. Undefined when it is Web Mercator or nothing is known.
 */
export function assetCrs(asset: PortolanAsset): CrsDefinition | undefined {
  const n = epsgNumber(asset.projCode);
  if (n !== undefined && WEB_MERCATOR_CODES.has(n)) return undefined;
  const raw = asset.raw as Record<string, unknown>;
  const projjson = raw["proj:projjson"];
  if (projjson && typeof projjson === "object" && !Array.isArray(projjson)) return projjson as Record<string, unknown>;
  const known = knownCrs(asset.projCode);
  if (known) return known;
  const wkt = raw["proj:wkt2"];
  return typeof wkt === "string" && wkt.trim() ? wkt : undefined;
}

/**
 * Whether the catalog lists a projection for an asset: any of the STAC projection fields the library reads
 * (`proj:code`, `proj:epsg`, `proj:projjson`, `proj:wkt2`). A raster without one is drawn as Web Mercator.
 */
export function listsProjection(asset: PortolanAsset): boolean {
  if (asset.projCode) return true;
  const raw = asset.raw as Record<string, unknown>;
  const projjson = raw["proj:projjson"];
  const wkt = raw["proj:wkt2"];
  return (!!projjson && typeof projjson === "object") || (typeof wkt === "string" && !!wkt.trim());
}

/** Whether a GeoParquet column's `crs` (PROJJSON, or absent for lon/lat) is longitude/latitude already. */
export function isLonLatCrs(crs: unknown): boolean {
  if (crs === undefined) return true; // GeoParquet: absent means OGC:CRS84.
  if (!crs || typeof crs !== "object") return typeof crs === "string" && (/^OGC:CRS84$/i.test(crs) || [4326, 4269, 4258].includes(epsgNumber(crs) ?? 0));
  const c = crs as { type?: unknown; id?: { authority?: unknown; code?: unknown } };
  const id = c.id;
  if (id && typeof id.authority === "string") {
    if (/^OGC$/i.test(id.authority) && String(id.code).toUpperCase() === "CRS84") return true;
    if (/^EPSG$/i.test(id.authority) && [4326, 4269, 4258].includes(Number(id.code))) return true;
  }
  return c.type === "GeographicCRS";
}

/** A converter for a CRS. proj4 is loaded on first use, so apps that only draw Web Mercator never download it. */
export async function crsConverter(crs: CrsDefinition): Promise<CrsConverter> {
  const { default: proj4 } = await import("proj4");
  // proj4 takes PROJ strings and WKT as text, PROJJSON as the object itself.
  const converter = (proj4 as unknown as (to: CrsDefinition) => { forward(p: number[]): number[]; inverse(p: number[]): number[] })(crs);
  return {
    forward: (p) => converter.forward(p) as [number, number],
    inverse: (p) => converter.inverse(p) as [number, number],
  };
}
