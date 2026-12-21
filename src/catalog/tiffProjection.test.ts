// @vitest-environment node
import { describe, expect, it } from "vitest";
import { writeArrayBuffer } from "geotiff";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { WEB_MERCATOR_CODES } from "./crs";
import { readTiffProjection } from "./tiffProjection";

const GEO_KEY_DIRECTORY = 34735;
const MODEL_TYPE = 1024;
const GEOGRAPHIC_TYPE = 2048;
const PROJECTED_TYPE = 3072;

interface Layout {
  /** GeoKeys as [id, value] pairs; none leaves the tag out. */
  keys?: [number, number][];
  big?: boolean;
  bigEndian?: boolean;
  /** Where the first directory sits. Default right after the header. */
  directoryAt?: number;
  /** Total size of the file. */
  size?: number;
}

/** A TIFF header by hand: one directory with ImageWidth and, when given, a GeoKey directory. Nothing else. */
function tiff({ keys, big = false, bigEndian = false, directoryAt, size }: Layout = {}): Uint8Array {
  const little = !bigEndian;
  const start = directoryAt ?? (big ? 16 : 8);
  const entries = keys ? 2 : 1;
  const entryBytes = big ? 20 : 12;
  const countBytes = big ? 8 : 2;
  const keysAt = start + countBytes + entries * entryBytes + (big ? 8 : 4);
  const shorts = keys ? [1, 1, 0, keys.length, ...keys.flatMap(([id, value]) => [id, 0, 1, value])] : [];
  const bytes = new Uint8Array(size ?? keysAt + shorts.length * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, value: number) => (big ? view.setBigUint64(at, BigInt(value), little) : view.setUint32(at, value, little));
  view.setUint16(0, little ? 0x4949 : 0x4d4d);
  view.setUint16(2, big ? 43 : 42, little);
  if (big) view.setUint16(4, 8, little);
  word(big ? 8 : 4, start);
  if (big) view.setBigUint64(start, BigInt(entries), little);
  else view.setUint16(start, entries, little);
  const entry = (index: number, tag: number, type: number, count: number, value: number) => {
    const at = start + countBytes + index * entryBytes;
    view.setUint16(at, tag, little);
    view.setUint16(at + 2, type, little);
    word(at + 4, count);
    word(at + (big ? 12 : 8), value);
  };
  entry(0, 256, 4, 1, 64);
  if (keys) entry(1, GEO_KEY_DIRECTORY, 3, shorts.length, keysAt);
  shorts.forEach((value, i) => view.setUint16(keysAt + i * 2, value, little));
  return bytes;
}

/** A host that honours range requests (or not), counting them. */
function host(file: Uint8Array | ArrayBuffer, options: { ranges?: boolean } = {}) {
  const bytes = file instanceof Uint8Array ? file : new Uint8Array(file);
  const asked: string[] = [];
  const fetch = async (_url: string, init: RequestInit = {}): Promise<Response> => {
    const range = /bytes=(\d+)-(\d+)/.exec(new Headers(init.headers).get("range") ?? "");
    asked.push(range ? range[0] : "whole");
    if (!range || options.ranges === false) return new Response(bytes.slice(), { status: 200, headers: { "Content-Length": String(bytes.length) } });
    const [from, to] = [Number(range[1]), Math.min(Number(range[2]), bytes.length - 1)];
    return new Response(bytes.slice(from, to + 1), { status: 206, headers: { "Content-Range": `bytes ${from}-${to}/${bytes.length}` } });
  };
  return { fetch, asked };
}

const read = (file: Uint8Array | ArrayBuffer, options?: { ranges?: boolean }) =>
  readTiffProjection("https://x.test/a.tif", { fetch: host(file, options).fetch });

describe("readTiffProjection", () => {
  it("reads the projected system's code, and knows Web Mercator", async () => {
    expect(
      await read(
        tiff({
          keys: [
            [MODEL_TYPE, 1],
            [PROJECTED_TYPE, 32633],
          ],
        }),
      ),
    ).toEqual({ epsg: 32633, webMercator: false });
    expect(await read(tiff({ keys: [[PROJECTED_TYPE, 3857]] }))).toEqual({ epsg: 3857, webMercator: true });
  });

  it("reads a geographic system when there is no projected one", async () => {
    expect(
      await read(
        tiff({
          keys: [
            [MODEL_TYPE, 2],
            [GEOGRAPHIC_TYPE, 4326],
          ],
        }),
      ),
    ).toEqual({ epsg: 4326, webMercator: false });
    // Both: the projected system is the file's.
    expect(
      await read(
        tiff({
          keys: [
            [GEOGRAPHIC_TYPE, 4326],
            [PROJECTED_TYPE, 32618],
          ],
        }),
      ),
    ).toEqual({ epsg: 32618, webMercator: false });
  });

  it("says a system the file defines itself is not Web Mercator, without a code", async () => {
    expect(await read(tiff({ keys: [[PROJECTED_TYPE, 32767]] }))).toEqual({ webMercator: false });
  });

  it("reads BigTIFF and big-endian files", async () => {
    expect(await read(tiff({ big: true, keys: [[PROJECTED_TYPE, 3035]] }))).toEqual({ epsg: 3035, webMercator: false });
    expect(await read(tiff({ bigEndian: true, keys: [[PROJECTED_TYPE, 27700]] }))).toEqual({ epsg: 27700, webMercator: false });
    expect(await read(tiff({ big: true, bigEndian: true, keys: [[PROJECTED_TYPE, 3857]] }))).toEqual({ epsg: 3857, webMercator: true });
  });

  it("agrees with a real GeoTIFF writer", async () => {
    const buffer = writeArrayBuffer(new Uint8Array(16), {
      width: 4,
      height: 4,
      ModelPixelScale: [1000, 1000, 0],
      ModelTiepoint: [0, 0, 0, 400000, 5600000, 0],
      ProjectedCSTypeGeoKey: 32633,
      GTModelTypeGeoKey: 1,
    }) as ArrayBuffer;
    expect(await read(buffer)).toEqual({ epsg: 32633, webMercator: false });
  });

  it("follows a directory that sits outside the first read, with one more request", async () => {
    const file = tiff({ keys: [[PROJECTED_TYPE, 2154]], directoryAt: 200_000 });
    const { fetch, asked } = host(file);
    expect(await readTiffProjection("https://x.test/a.tif", { fetch })).toEqual({ epsg: 2154, webMercator: false });
    expect(asked).toEqual(["bytes=0-65535", "bytes=200000-216383"]);
  });

  it("can't tell without GeoKeys, from a file that isn't a TIFF, or when the read fails", async () => {
    expect(await read(tiff())).toBeUndefined();
    expect(await read(new TextEncoder().encode("PAR1 this is not a TIFF at all, only some bytes"))).toBeUndefined();
    expect(
      await readTiffProjection("https://x.test/a.tif", {
        fetch: () => {
          throw new Error("offline");
        },
      }),
    ).toBeUndefined();
  });

  it("doesn't download a file from a server that ignores ranges", async () => {
    const large = tiff({ keys: [[PROJECTED_TYPE, 32633]], size: 300_000 });
    expect(await read(large, { ranges: false })).toBeUndefined();
    // A file no longer than the read is the same bytes either way.
    expect(await read(tiff({ keys: [[PROJECTED_TYPE, 32633]] }), { ranges: false })).toEqual({ epsg: 32633, webMercator: false });
  });
});

// The reader is a piece that loads on first need: a catalog that lists its projections never downloads it. That only
// holds while it imports nothing itself and nothing imports it except through `import()`.
describe("the header reader as a piece of its own", () => {
  const src = resolve(import.meta.dirname, "..");
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

  it("imports nothing but types", () => {
    const source = readFileSync(join(src, "catalog/tiffProjection.ts"), "utf8");
    expect(source.match(/^import (?!type )/gm)).toBeNull();
  });

  it("is only ever loaded with import()", () => {
    const users = walk(src)
      .filter((file) => !/\.test\.tsx?$/.test(file))
      .filter((file) => /from "[^"]*\/tiffProjection"/.test(readFileSync(file, "utf8")));
    expect(users).toEqual([]);
  });

  it("knows the same Web Mercator codes as the rest of the library, as far as a GeoKey can hold them", async () => {
    for (const code of [...WEB_MERCATOR_CODES].filter((c) => c < 65536)) {
      expect(await read(tiff({ keys: [[PROJECTED_TYPE, code]] }))).toEqual({ epsg: code, webMercator: true });
    }
  });
});
