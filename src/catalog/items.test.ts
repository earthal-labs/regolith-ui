import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { itemFromRow, itemsMirrorUrl } from "./items";
import { loadItems, parseCollection } from "./load";

const URL_ = "https://data.test/grid/temp_f-hourly/collection.json";
const collection = (extra: Record<string, unknown> = {}) =>
  parseCollection(
    {
      type: "Collection",
      id: "grid/temp_f-hourly",
      stac_version: "1.1.0",
      description: "",
      links: [
        { rel: "item", href: "./temp-2026120819/temp-2026120819.json", title: "temp-2026120819" },
        { rel: "item", href: "./temp-2026120820/temp-2026120820.json", title: "temp-2026120820" },
        { rel: "item", href: "./temp-2026120821/temp-2026120821.json", title: "temp-2026120821" },
      ],
      assets: { "geoparquet-items": { href: "./items.parquet", type: "application/vnd.apache.parquet", roles: ["collection-mirror"] } },
      ...extra,
    },
    URL_,
  );

describe("stac-geoparquet item mirror", () => {
  it("finds Portolan's mirror asset, or an older rel items link", () => {
    expect(itemsMirrorUrl(collection())).toBe("https://data.test/grid/temp_f-hourly/items.parquet");
    const old = collection({ assets: {}, links: [{ rel: "items", href: "./items.parquet", type: "application/vnd.apache.parquet" }] });
    expect(itemsMirrorUrl(old)).toBe("https://data.test/grid/temp_f-hourly/items.parquet");
    expect(itemsMirrorUrl(collection({ assets: {} }))).toBeUndefined();
  });

  it("loads every item in one request, with asset hrefs relative to each item's own JSON", async () => {
    const parquet = readFileSync(resolve(process.cwd(), "test/fixtures/items-mirror/items.parquet"));
    const requested: string[] = [];
    const fetch = async (url: string) => {
      requested.push(url);
      return url.endsWith("items.parquet") ? new Response(parquet) : new Response("", { status: 404 });
    };
    const items = await loadItems(collection(), { fetch });
    expect(requested).toEqual(["https://data.test/grid/temp_f-hourly/items.parquet"]);
    expect(items.map((i) => i.start)).toEqual(["2026-12-08T19:00:00.000Z", "2026-12-08T20:00:00.000Z", "2026-12-08T21:00:00.000Z"]);
    expect(items[0]!.assets[0]!.href).toBe("https://data.test/grid/temp_f-hourly/temp-2026120819/temp-2026120819.tif");
    expect(items[0]!.bbox).toEqual([-125, 24, -66, 50]);
  });

  it("falls back to the item JSONs when the mirror can't be read", async () => {
    const item = (id: string) => ({ type: "Feature", id, properties: { datetime: "2026-12-08T19:00:00Z" }, assets: {}, links: [] });
    const fetch = async (url: string) =>
      url.endsWith(".json") ? new Response(JSON.stringify(item(url.split("/").at(-2)!))) : new Response("", { status: 500 });
    const items = await loadItems(collection(), { fetch });
    expect(items.map((i) => i.id)).toEqual(["temp-2026120819", "temp-2026120820", "temp-2026120821"]);
  });

  it("reads struct columns as hyparquet returns them", () => {
    const item = itemFromRow(
      {
        id: "d1",
        datetime: null,
        start_datetime: new Date("2026-12-08T00:00:00Z"),
        end_datetime: new Date("2026-12-08T23:59:59Z"),
        bbox: { xmin: 1, ymin: 2, xmax: 3, ymax: 4 },
        geometry: new Uint8Array([1, 2]),
        assets: { data: { href: "./d1.tif", roles: ["data"], "render:rescale": [[0, 255]] }, thumbnail: null },
        links: [],
      },
      collection({ links: [] }),
    )!;
    expect(item.start).toBe("2026-12-08T00:00:00.000Z");
    expect(item.assets.map((a) => [a.key, a.href])).toEqual([["data", "https://data.test/grid/temp_f-hourly/d1/d1.tif"]]);
    expect(item.bbox).toEqual([1, 2, 3, 4]);
  });
});
