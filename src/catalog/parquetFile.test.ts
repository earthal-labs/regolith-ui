import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readTable } from "./table";

const bytes = readFileSync(resolve(__dirname, "../../test/fixtures/items-mirror/items.parquet"));
const body = () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/**
 * A host that compresses files on the fly: HEAD reports the compressed length, a ranged GET counts bytes against the
 * file as served, and a whole GET hands back the real file (the browser decompresses it).
 */
function compressingHost({ sayEncoding }: { sayEncoding: boolean }) {
  const calls: string[] = [];
  const fake = vi.fn(async (_url: string, init?: RequestInit) => {
    const range = new Headers(init?.headers).get("Range");
    calls.push(init?.method === "HEAD" ? "HEAD" : range ? `GET ${range}` : "GET");
    const headers: Record<string, string> = { "Content-Length": String(Math.floor(bytes.byteLength / 3)) };
    if (sayEncoding) headers["Content-Encoding"] = "gzip";
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers });
    if (range) {
      // The wrong bytes: the start of the file, not its footer.
      return new Response(body().slice(0, 64), { status: 206 });
    }
    return new Response(body(), { status: 200 });
  });
  vi.stubGlobal("fetch", fake);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("reading Parquet from a host that compresses it", () => {
  it("reads the whole file when the host says it compresses, instead of failing with footer != PAR1", async () => {
    const calls = compressingHost({ sayEncoding: true });
    const rows = await readTable("https://example.org/items.parquet");
    expect(rows.length).toBeGreaterThan(0);
    expect(calls).toEqual(["HEAD", "GET"]);
  });

  it("falls back to the whole file when a ranged read lands in the wrong place", async () => {
    const calls = compressingHost({ sayEncoding: false });
    const rows = await readTable("https://example.org/items.parquet");
    expect(rows.length).toBeGreaterThan(0);
    expect(calls.at(-1)).toBe("GET");
  });
});
