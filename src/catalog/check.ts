import { fetchJson, flattenCollections, loadCatalog, parseItem, type FetchLike } from "./load";
import { isCOG, isGeoParquet, isPMTiles, renderPath, unlistedRaster } from "./render";
import type { PortolanAsset, PortolanCollection, RenderPath } from "./types";

export type CheckLevel = "pass" | "warn" | "fail";

export interface CatalogCheckFinding {
  level: CheckLevel;
  /** The Portolan requirement it tests, e.g. `PORTO-CORE-043`, `load` for the catalog itself, or `projection` for a raster's. */
  rule: string;
  url: string;
  message: string;
}

export interface CatalogCheckReport {
  url: string;
  /** False when any finding is `fail`. */
  ok: boolean;
  /** How many partial-read files were probed. */
  files: number;
  findings: CatalogCheckFinding[];
}

export interface CatalogCheckOptions {
  fetch?: FetchLike;
  /** Origin to send for the CORS checks (outside a browser). Default `https://example.org` in Node, none in a browser. */
  origin?: string;
  /** Most partial-read files to probe. Default 6. */
  maxFiles?: number;
  /** Most rasters to open when the catalog lists no projection for them. Default 20. */
  maxRasters?: number;
  signal?: AbortSignal;
}

const LOAD = "load";
const RANGES = "PORTO-CORE-043";
const CORS_HEADERS = "PORTO-CORE-045";
const CORS = "PORTO-CORE-086";
const PROJECTION = "projection";

const COPC = (a: PortolanAsset) => a.type === "application/vnd.laszip+copc" || /\.copc\.laz(\?|#|$)/i.test(a.href);

/** Whether a file is read in parts, so the byte-range rules apply to it. */
export const isPartialRead = (a: PortolanAsset): boolean => isPMTiles(a) || isGeoParquet(a) || isCOG(a) || COPC(a);

const inBrowser = () => typeof window !== "undefined" && typeof document !== "undefined";

const headerList = (value: string | null) =>
  (value ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

const allows = (list: string[], name: string) => list.includes("*") || list.includes(name);

const megabytes = (n: number) => `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;

/**
 * Checks that a server can host a Portolan catalog for the browser: the catalog loads, cross-origin reads are
 * allowed, and files read in parts (COG, GeoParquet, PMTiles, COPC) answer byte-range requests. It follows the
 * Data Storage rules of the Portolan spec (requirements PORTO-CORE-043, -045 and -086) and reports in plain words.
 * It also warns about rasters the map can't draw for their projection (see docs/projections.md).
 *
 * In Node (or with `origin` set) it sends an `Origin` header and reads the CORS headers itself. In a browser it can't
 * set `Origin`, so a cross-origin read that fails is reported as a likely CORS problem.
 *
 * Never throws for a server problem; it reports it.
 */
export async function checkCatalog(url: string, options: CatalogCheckOptions = {}): Promise<CatalogCheckReport> {
  const doFetch: FetchLike = options.fetch ?? globalThis.fetch.bind(globalThis);
  const origin = options.origin ?? (inBrowser() ? undefined : "https://example.org");
  const findings: CatalogCheckFinding[] = [];
  const add = (level: CheckLevel, rule: string, at: string, message: string) => findings.push({ level, rule, url: at, message });
  const withOrigin = (headers: Record<string, string> = {}): Record<string, string> => (origin ? { ...headers, Origin: origin } : headers);
  const crossOrigin = (at: string) => inBrowser() && new URL(at, globalThis.location.href).origin !== globalThis.location.origin;
  const report = (files: number): CatalogCheckReport => ({ url, ok: !findings.some((f) => f.level === "fail"), files, findings });

  // The catalog file itself, and cross-origin reads of metadata.
  let root: Response;
  try {
    root = await doFetch(url, { signal: options.signal, headers: withOrigin({ Accept: "application/json" }) });
  } catch {
    add(
      "fail",
      crossOrigin(url) ? CORS : LOAD,
      url,
      crossOrigin(url)
        ? "The catalog can't be read from this site. The server is down, or it doesn't allow reads from other sites (CORS)."
        : "The catalog can't be reached. Check the address and that the server is up.",
    );
    return report(0);
  }
  if (!root.ok) {
    add("fail", LOAD, url, `The catalog answers HTTP ${root.status}. Check the address.`);
    return report(0);
  }
  if (origin) checkAllowOrigin(root, url, origin, add);

  let catalog;
  try {
    catalog = await loadCatalog(url, { fetch: doFetch, signal: options.signal });
  } catch (error) {
    add("fail", LOAD, url, `The catalog doesn't load: ${error instanceof Error ? error.message : String(error)}`);
    return report(0);
  }
  add("pass", LOAD, url, `The catalog loads: ${flattenCollections(catalog).length} collections.`);

  // A sample of the files read in parts: collection assets first, then the first item of collections without any.
  const files = await sampleFiles(flattenCollections(catalog), options.maxFiles ?? 6, doFetch, options.signal);
  if (files.length === 0) add("pass", RANGES, url, "No files read in parts (COG, GeoParquet, PMTiles, COPC), so byte ranges aren't needed.");
  for (const href of files) await checkFile(href, doFetch, origin, options.signal, crossOrigin(href), add);
  await checkProjections(url, flattenCollections(catalog), options.maxRasters ?? 20, doFetch, options.signal, add);
  return report(files.length);
}

const fileName = (href: string) => decodeURIComponent((href.split(/[?#]/)[0] ?? href).split("/").pop() || href);

/**
 * Rasters the map can't draw for their projection: one the library has no definition for, or none listed in the catalog
 * for a file that isn't Web Mercator. The second kind is only known from the file, so its header is read.
 */
async function checkProjections(
  catalogUrl: string,
  collections: PortolanCollection[],
  max: number,
  doFetch: FetchLike,
  signal: AbortSignal | undefined,
  add: (l: CheckLevel, r: string, u: string, m: string) => void,
): Promise<void> {
  let opened = 0;
  let unread = 0;
  let series = 0;
  for (const c of collections) {
    let assets = c.assets;
    let path: RenderPath = renderPath(c);
    if (path.kind === "items" && c.itemLinks[0] && series < max) {
      // A time series keeps its files on its items: the first one speaks for the rest.
      series += 1;
      try {
        assets = parseItem(await fetchJson(c.itemLinks[0], { fetch: doFetch, signal }), c.itemLinks[0]).assets;
        path = renderPath({ assets, columns: [], raw: {}, itemLinks: [] } as unknown as PortolanCollection);
      } catch {
        continue;
      }
    }
    if (path.kind === "none" && path.code === "render.projection") {
      const cog = assets.find((a) => (a.roles.includes("visual") || a.roles.includes("data")) && isCOG(a));
      add(
        "warn",
        PROJECTION,
        cog?.href ?? c.url,
        `${cog ? fileName(cog.href) : c.id}: it is in ${path.values?.crs ?? "a projection"}, a projection the map doesn't know.`,
      );
      continue;
    }
    const raster = unlistedRaster(path);
    if (!raster) continue;
    if (opened >= max) {
      unread += 1;
      continue;
    }
    opened += 1;
    // Loaded on first need, like the map does: a catalog that lists its projections never reads a header.
    const { readTiffProjection } = await import("./tiffProjection");
    const projection = await readTiffProjection(raster.href, { fetch: doFetch, signal });
    if (projection && !projection.webMercator)
      add("warn", PROJECTION, raster.href, `${fileName(raster.href)}: the catalog doesn't list its projection, so the map can't draw it.`);
  }
  if (unread > 0)
    add(
      "warn",
      PROJECTION,
      catalogUrl,
      unread === 1 ? "1 more raster doesn't list its projection and wasn't opened." : `${unread} more rasters don't list their projection and weren't opened.`,
    );
}

function checkAllowOrigin(response: Response, at: string, origin: string, add: (l: CheckLevel, r: string, u: string, m: string) => void): boolean {
  const allowed = response.headers.get("access-control-allow-origin");
  if (allowed === "*" || allowed === origin) return true;
  add(
    "fail",
    CORS,
    at,
    allowed
      ? `Only ${allowed} may read this from a browser. Other sites, such as your viewer's, can't. Allow cross-origin GET and HEAD (Access-Control-Allow-Origin: *).`
      : "Browsers on other sites can't read this: there is no Access-Control-Allow-Origin header. Allow cross-origin GET and HEAD (Access-Control-Allow-Origin: *).",
  );
  return false;
}

async function sampleFiles(collections: PortolanCollection[], max: number, doFetch: FetchLike, signal?: AbortSignal): Promise<string[]> {
  const out = new Set<string>();
  for (const c of collections) {
    if (out.size >= max) break;
    const own = c.assets.find(isPartialRead);
    if (own) {
      out.add(own.href);
      continue;
    }
    const first = c.itemLinks[0];
    if (!first) continue;
    try {
      const item = parseItem(await fetchJson(first, { fetch: doFetch, signal }), first);
      const asset = item.assets.find(isPartialRead);
      if (asset) out.add(asset.href);
    } catch {
      // An item that won't load is the catalog's problem, not the server's; the viewer reports it.
    }
  }
  return [...out].slice(0, max);
}

async function checkFile(
  href: string,
  doFetch: FetchLike,
  origin: string | undefined,
  signal: AbortSignal | undefined,
  crossOrigin: boolean,
  add: (l: CheckLevel, r: string, u: string, m: string) => void,
): Promise<void> {
  const name = fileName(href);
  let failed = false;
  const fail = (rule: string, message: string) => {
    failed = true;
    add("fail", rule, href, `${name}: ${message}`);
  };

  // HEAD: an accurate size, and Accept-Ranges.
  let size: number | undefined;
  try {
    const head = await doFetch(href, { method: "HEAD", signal, headers: origin ? { Origin: origin } : {} });
    if (!head.ok) {
      fail(RANGES, head.status === 404 ? "the file isn't there (HTTP 404)." : `HEAD answers HTTP ${head.status}. Readers ask for the file's size first.`);
      return;
    }
    const length = Number(head.headers.get("content-length"));
    if (Number.isFinite(length) && length > 0) size = length;
    else fail(RANGES, "HEAD gives no Content-Length, so readers can't find the end of the file, where its index is.");
    if (head.headers.get("content-encoding")) fail(RANGES, "the server compresses it on the way out, which breaks byte ranges. Serve it as stored.");
    if (head.headers.get("accept-ranges")?.toLowerCase() !== "bytes" && !crossOrigin)
      add("warn", RANGES, href, `${name}: the server doesn't say Accept-Ranges: bytes. Readers may still work if ranges are honoured.`);
  } catch {
    fail(crossOrigin ? CORS : RANGES, crossOrigin ? "a browser on this site can't read it (CORS), or the server is down." : "it can't be reached.");
    return;
  }

  // A small range: must come back 206 with just those bytes.
  try {
    const part = await doFetch(href, { signal, headers: origin ? { Range: "bytes=0-15", Origin: origin } : { Range: "bytes=0-15" } });
    const body = await part.arrayBuffer().catch(() => new ArrayBuffer(0));
    if (part.status === 200)
      fail(
        RANGES,
        `asked for 16 bytes, the server sent the whole file${size ? ` (${megabytes(size)})` : ""}. It must honour Range requests with 206 Partial Content.`,
      );
    else if (part.status !== 206) fail(RANGES, `a range request answers HTTP ${part.status}; it should be 206 Partial Content.`);
    else if (body.byteLength > 16) fail(RANGES, `asked for 16 bytes, got ${body.byteLength}.`);
    else if (crossOrigin && !part.headers.get("content-range"))
      add("warn", CORS_HEADERS, href, `${name}: Content-Range isn't exposed to browsers (Access-Control-Expose-Headers).`);
    if (origin) {
      if (!checkAllowOrigin(part, href, origin, add)) failed = true;
      const exposed = headerList(part.headers.get("access-control-expose-headers"));
      const missing = ["content-range", "accept-ranges", "etag"].filter((h) => !allows(exposed, h));
      if (missing.length)
        add(
          "warn",
          CORS_HEADERS,
          href,
          `${name}: browsers can't see ${missing.join(", ")}. Add ${missing.length === 1 ? "it" : "them"} to Access-Control-Expose-Headers.`,
        );
    }
  } catch {
    fail(crossOrigin ? CORS : RANGES, crossOrigin ? "a range request from this site is refused (CORS). Allow the Range header." : "a range request fails.");
    return;
  }

  // Preflight (outside a browser only): Range and the conditional headers must be allowed.
  if (origin) {
    try {
      const pre = await doFetch(href, {
        method: "OPTIONS",
        signal,
        headers: { Origin: origin, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "range,if-none-match" },
      });
      const allowed = headerList(pre.headers.get("access-control-allow-headers"));
      if (!pre.ok || !allows(allowed, "range")) fail(CORS_HEADERS, "browsers may not send Range to it. Add Range to Access-Control-Allow-Headers.");
      else {
        const missing = ["if-match", "if-modified-since", "if-none-match", "if-unmodified-since"].filter((h) => !allows(allowed, h));
        if (missing.length) add("warn", CORS_HEADERS, href, `${name}: allow ${missing.join(", ")} too, so browsers can revalidate cached ranges.`);
      }
    } catch {
      fail(CORS_HEADERS, "the CORS preflight (OPTIONS) fails.");
    }
  }

  if (!failed) add("pass", RANGES, href, `${name}: byte ranges work${size ? ` (${megabytes(size)})` : ""}.`);
}

/** The report as plain lines, failures first: for a terminal or a log. */
export function formatCatalogCheck(report: CatalogCheckReport): string {
  const order: Record<CheckLevel, number> = { fail: 0, warn: 1, pass: 2 };
  const mark: Record<CheckLevel, string> = { fail: "✗", warn: "!", pass: "✓" };
  const lines = [...report.findings].sort((a, b) => order[a.level] - order[b.level]).map((f) => `${mark[f.level]} ${f.message} [${f.rule}]`);
  const verdict = report.ok ? "Ready for the browser." : "Not ready: fix the ✗ lines.";
  return [`Catalog check: ${report.url}`, ...lines, verdict].join("\n");
}
