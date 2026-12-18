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
