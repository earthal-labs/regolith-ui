// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkCatalog, formatCatalogCheck } from "./check";

const BASE = "https://data.example.com/";
const FILE = new Uint8Array(4096).map((_, i) => i % 251);

const files: Record<string, unknown> = {
  "catalog.json": {
    type: "Catalog",
    id: "root",
    stac_version: "1.1.0",
    description: "Test",
    links: [{ rel: "child", href: "./roads/collection.json", type: "application/json" }],
  },
  "roads/collection.json": {
    type: "Collection",
    id: "roads",
    stac_version: "1.1.0",
    description: "Roads",
    license: "CC-BY-4.0",
    extent: { spatial: { bbox: [[0, 0, 1, 1]] }, temporal: { interval: [[null, null]] } },
    links: [],
    assets: { data: { href: "./roads.parquet", type: "application/vnd.apache.parquet", roles: ["data"] } },
  },
};

interface ServerFaults {
  noCors?: boolean;
  noRanges?: boolean;
  noRangeHeaderAllowed?: boolean;
  noExpose?: boolean;
}

/** A fake static host. A good one follows Portolan's Data Storage rules; each fault breaks one of them. */
function server(faults: ServerFaults = {}) {
  return async (input: string, init: RequestInit = {}): Promise<Response> => {
    const path = input.replace(BASE, "");
    const method = init.method ?? "GET";
    const headers = new Headers(init.headers);
    const cors: Record<string, string> = faults.noCors ? {} : { "Access-Control-Allow-Origin": "*" };
    if (!faults.noCors && !faults.noExpose) cors["Access-Control-Expose-Headers"] = "Content-Range, Accept-Ranges, ETag";
    if (method === "OPTIONS") {
      const allow = faults.noRangeHeaderAllowed ? "if-none-match" : "range, if-match, if-modified-since, if-none-match, if-unmodified-since";
      return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Headers": allow, "Access-Control-Allow-Methods": "GET, HEAD" } });
    }
    if (path in files) return new Response(JSON.stringify(files[path]), { headers: { ...cors, "Content-Type": "application/json" } });
    if (path !== "roads/roads.parquet") return new Response("not found", { status: 404 });
    const base = { ...cors, ETag: '"abc"', ...(faults.noRanges ? {} : { "Accept-Ranges": "bytes" }) };
    if (method === "HEAD") return new Response(null, { headers: { ...base, "Content-Length": String(FILE.length) } });
    const range = /bytes=(\d+)-(\d+)/.exec(headers.get("Range") ?? "");
    if (!range || faults.noRanges) return new Response(FILE, { headers: { ...base, "Content-Length": String(FILE.length) } });
    const [from, to] = [Number(range[1]), Number(range[2])];
    return new Response(FILE.slice(from, to + 1), { status: 206, headers: { ...base, "Content-Range": `bytes ${from}-${to}/${FILE.length}` } });
  };
}

const failures = (r: Awaited<ReturnType<typeof checkCatalog>>) => r.findings.filter((f) => f.level === "fail").map((f) => f.rule);

describe("checkCatalog", () => {
  it("passes a host that follows the rules, and probes the file read in parts", async () => {
    const report = await checkCatalog(BASE + "catalog.json", { fetch: server() });
    expect(report.ok).toBe(true);
    expect(report.files).toBe(1);
    expect(report.findings.filter((f) => f.level !== "pass")).toEqual([]);
    expect(formatCatalogCheck(report)).toMatch(/Ready for the browser/);
  });

  it("fails a host without CORS headers", async () => {
    const report = await checkCatalog(BASE + "catalog.json", { fetch: server({ noCors: true }) });
    expect(report.ok).toBe(false);
    expect(failures(report)).toContain("PORTO-CORE-086");
  });

  it("fails a host that sends the whole file for a range request", async () => {
    const report = await checkCatalog(BASE + "catalog.json", { fetch: server({ noRanges: true }) });
    expect(report.ok).toBe(false);
    expect(failures(report)).toContain("PORTO-CORE-043");
    expect(report.findings.find((f) => f.level === "fail")?.message).toMatch(/whole file/);
  });

  it("fails a host whose CORS policy doesn't allow the Range header", async () => {
    const report = await checkCatalog(BASE + "catalog.json", { fetch: server({ noRangeHeaderAllowed: true }) });
    expect(failures(report)).toEqual(["PORTO-CORE-045"]);
  });

  it("warns, without failing, when headers aren't exposed", async () => {
    const report = await checkCatalog(BASE + "catalog.json", { fetch: server({ noExpose: true }) });
    expect(report.ok).toBe(true);
    expect(report.findings.some((f) => f.level === "warn" && /Expose-Headers/.test(f.message))).toBe(true);
  });

  it("reports a missing catalog instead of throwing", async () => {
    const report = await checkCatalog(BASE + "nope.json", { fetch: server() });
    expect(report.ok).toBe(false);
    expect(report.findings[0]?.message).toMatch(/HTTP 404/);
  });
});

const COG = "image/tiff; application=geotiff; profile=cloud-optimized";

/** A TIFF whose header names one projected system in its GeoKeys. */
function tiffIn(epsg: number): Uint8Array {
  const bytes = new Uint8Array(2048);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, 0x4949);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 1, true);
  view.setUint16(10, 34735, true);
  view.setUint16(12, 3, true);
  view.setUint32(14, 8, true);
  view.setUint32(18, 32, true);
  [1, 1, 0, 1, 3072, 0, 1, epsg].forEach((value, i) => view.setUint16(32 + i * 2, value, true));
  return bytes;
}

const raster = (id: string, asset: Record<string, unknown>, links: unknown[] = []) => ({
  type: "Collection",
  id,
  stac_version: "1.1.0",
  description: id,
  license: "CC0-1.0",
  extent: { spatial: { bbox: [[0, 0, 1, 1]] }, temporal: { interval: [[null, null]] } },
  links,
  assets: asset.href ? { data: { type: COG, roles: ["data"], ...asset } } : {},
});

/** A well-behaved host for a catalog of rasters: `listed` is what the catalog says of each, `inFile` what its file says. */
function rasterHost(listed: Record<string, Record<string, unknown>>, inFile: Record<string, number>) {
  const docs: Record<string, unknown> = {
    "catalog.json": {
      type: "Catalog",
      id: "root",
      stac_version: "1.1.0",
      description: "x",
      links: Object.keys(listed).map((id) => ({ rel: "child", href: `./${id}/collection.json` })),
    },
  };
  for (const [id, fields] of Object.entries(listed)) {
    if (id !== "series") docs[`${id}/collection.json`] = raster(id, { href: `./${id}.tif`, ...fields });
    else {
      docs[`${id}/collection.json`] = raster(id, {}, [{ rel: "item", href: "./h0.json" }]);
      docs[`${id}/h0.json`] = {
        type: "Feature",
        id: "h0",
        properties: { datetime: "2026-12-08T00:00:00Z", ...fields },
        assets: { data: { href: "./h0.tif", type: COG, roles: ["data"] } },
        links: [],
      };
    }
  }
  const opened: string[] = [];
  const fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const path = input.replace(BASE, "");
    const method = init.method ?? "GET";
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Content-Range, Accept-Ranges, ETag" };
    if (method === "OPTIONS")
      return new Response(null, {
        status: 204,
        headers: { ...cors, "Access-Control-Allow-Headers": "range, if-match, if-modified-since, if-none-match, if-unmodified-since" },
      });
    if (path in docs) return new Response(JSON.stringify(docs[path]), { headers: { ...cors, "Content-Type": "application/json" } });
    const epsg = inFile[path.split("/").pop()!.replace(".tif", "")];
    if (!epsg) return new Response("not found", { status: 404 });
    const file = tiffIn(epsg);
    const base = { ...cors, ETag: '"abc"', "Accept-Ranges": "bytes" };
    if (method === "HEAD") return new Response(null, { headers: { ...base, "Content-Length": String(file.length) } });
    const range = /bytes=(\d+)-(\d+)/.exec(new Headers(init.headers).get("Range") ?? "")!;
    const [from, to] = [Number(range[1]), Math.min(Number(range[2]), file.length - 1)];
    // The projection is read from the start of the file with a larger request than the 16-byte range probe.
    if (to > 15) opened.push(path);
    return new Response(file.slice(from, to + 1), { status: 206, headers: { ...base, "Content-Range": `bytes ${from}-${to}/${file.length}` } });
  };
  return { fetch, opened };
}

const projection = (r: Awaited<ReturnType<typeof checkCatalog>>) => r.findings.filter((f) => f.rule === "projection").map((f) => `${f.level} ${f.message}`);

describe("checkCatalog on rasters' projections", () => {
  it("warns about a raster the catalog lists no projection for when its file isn't Web Mercator", async () => {
    const host = rasterHost({ utm: {}, webmerc: {}, listed: { "proj:code": "EPSG:32633" } }, { utm: 32618, webmerc: 3857, listed: 32633 });
    const report = await checkCatalog(BASE + "catalog.json", { fetch: host.fetch });
    expect(projection(report)).toEqual(["warn utm.tif: the catalog doesn't list its projection, so the map can't draw it."]);
    expect(report.findings.find((f) => f.rule === "projection")?.url).toBe(BASE + "utm/utm.tif");
    // A warning, not a failure; and a file whose projection is listed is never opened for it.
    expect(report.ok).toBe(true);
    expect(host.opened).toEqual(["utm/utm.tif", "webmerc/webmerc.tif"]);
    expect(formatCatalogCheck(report)).toMatch(/! utm\.tif: the catalog doesn't list its projection, so the map can't draw it\. \[projection\]/);
  });

  it("warns about a projection the map doesn't know, and looks at a time series' first item", async () => {
    const host = rasterHost({ odd: { "proj:code": "EPSG:2263" }, series: {} }, { odd: 2263, h0: 3035 });
    const report = await checkCatalog(BASE + "catalog.json", { fetch: host.fetch });
    expect(projection(report)).toEqual([
      "warn odd.tif: it is in EPSG:2263, a projection the map doesn't know.",
      "warn h0.tif: the catalog doesn't list its projection, so the map can't draw it.",
    ]);
    expect(host.opened).toEqual(["series/h0.tif"]);
  });

  it("opens only so many files, and says how many it left", async () => {
    const host = rasterHost({ a: {}, b: {}, c: {} }, { a: 32618, b: 32618, c: 32618 });
    const report = await checkCatalog(BASE + "catalog.json", { fetch: host.fetch, maxRasters: 1 });
    expect(projection(report)).toEqual([
      "warn a.tif: the catalog doesn't list its projection, so the map can't draw it.",
      "warn 2 more rasters don't list their projection and weren't opened.",
    ]);
    expect(host.opened).toEqual(["a/a.tif"]);
  });
});
