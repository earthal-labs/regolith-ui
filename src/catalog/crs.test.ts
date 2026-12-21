// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assetCrs, crsConverter, epsgNumber, isLonLatCrs, knownCrs, listsProjection } from "./crs";
import { parseItem } from "./load";
import { renderPath, unlistedRaster } from "./render";
import type { PortolanAsset, PortolanCollection } from "./types";

const cog = (raw: Record<string, unknown>): PortolanAsset => ({
  key: "data",
  href: "https://x.test/a.tif",
  type: "image/tiff; application=geotiff; profile=cloud-optimized",
  roles: ["data"],
  projCode: typeof raw["proj:code"] === "string" ? raw["proj:code"] : undefined,
  raw: { href: "https://x.test/a.tif", ...raw },
});

const collection = (asset: PortolanAsset) => ({ id: "c", assets: [asset], columns: [], raw: {}, itemLinks: [] }) as unknown as PortolanCollection;

describe("CRS lookup", () => {
  it("reads EPSG codes and knows the UTM zones without a table entry each", () => {
    expect(epsgNumber("EPSG:2056")).toBe(2056);
    expect(epsgNumber("epsg::25832")).toBe(25832);
    expect(epsgNumber("OGC:CRS84")).toBeUndefined();
    expect(knownCrs("EPSG:32633")).toBe("+proj=utm +zone=33 +datum=WGS84 +units=m +no_defs");
    expect(knownCrs("EPSG:32718")).toContain("+south");
    expect(knownCrs("EPSG:26918")).toContain("+datum=NAD83");
    expect(knownCrs("EPSG:25832")).toContain("+ellps=GRS80");
    expect(knownCrs("EPSG:32661")).toBeUndefined(); // polar, not a UTM zone
    expect(knownCrs("EPSG:9999")).toBeUndefined();
  });

  it("prefers the asset's own definition, and leaves Web Mercator alone", () => {
    const projjson = { type: "ProjectedCRS", name: "x" };
    expect(assetCrs(cog({ "proj:code": "EPSG:3857" }))).toBeUndefined();
    expect(assetCrs(cog({ "proj:code": "EPSG:2056", "proj:projjson": projjson }))).toBe(projjson);
    expect(assetCrs(cog({ "proj:code": "EPSG:2056" }))).toContain("+proj=somerc");
    expect(assetCrs(cog({ "proj:code": "EPSG:9999", "proj:wkt2": 'PROJCRS["x"]' }))).toBe('PROJCRS["x"]');
    expect(assetCrs(cog({ "proj:code": "EPSG:9999" }))).toBeUndefined();
  });

  it("draws a COG it can project, and explains one it can't", () => {
    expect(renderPath(collection(cog({ "proj:code": "EPSG:3857" })))).not.toHaveProperty("crs");
    expect(renderPath(collection(cog({ "proj:code": "EPSG:2056" })))).toMatchObject({ kind: "cog", crs: expect.stringContaining("somerc") as unknown });
    expect(renderPath(collection(cog({ "proj:code": "EPSG:9999" })))).toMatchObject({ kind: "none", code: "render.projection", values: { crs: "EPSG:9999" } });
  });

  it("knows a raster the catalog lists no projection for: drawn as Web Mercator, to be checked against the file", () => {
    expect(listsProjection(cog({}))).toBe(false);
    expect(listsProjection(cog({ "proj:code": "EPSG:3857" }))).toBe(true);
    expect(listsProjection(cog({ "proj:projjson": { type: "ProjectedCRS" } }))).toBe(true);
    expect(listsProjection(cog({ "proj:wkt2": 'PROJCRS["x"]' }))).toBe(true);
    expect(listsProjection(cog({ "proj:wkt2": "  " }))).toBe(false);
    const bare = cog({});
    expect(renderPath(collection(bare))).toEqual({ kind: "cog", asset: bare });
    expect(unlistedRaster(renderPath(collection(bare)))).toBe(bare);
    // Listed, in Web Mercator or not, or not drawable at all: nothing to check.
    expect(unlistedRaster(renderPath(collection(cog({ "proj:code": "EPSG:3857" }))))).toBeUndefined();
    expect(unlistedRaster(renderPath(collection(cog({ "proj:code": "EPSG:32633" }))))).toBeUndefined();
    expect(unlistedRaster(renderPath(collection(cog({ "proj:code": "EPSG:9999" }))))).toBeUndefined();
  });

  it("takes the projection from the item's properties, where Portolan writes it", () => {
    const item = parseItem(
      {
        type: "Feature",
        id: "relief",
        properties: { datetime: "2026-01-01T00:00:00Z", "proj:code": "EPSG:2056" },
        assets: {
          data: { href: "./relief.tif", type: "image/tiff; application=geotiff; profile=cloud-optimized", roles: ["data"] },
          web: { href: "./relief-web.tif", type: "image/tiff; application=geotiff; profile=cloud-optimized", roles: ["visual"], "proj:code": "EPSG:3857" },
        },
      },
      "https://x.test/c/relief/relief.json",
    );
    expect(item.assets.map((a) => a.projCode)).toEqual(["EPSG:2056", "EPSG:3857"]);
    // The Web Mercator visual asset draws as it is; without it the data file is warped.
    expect(renderPath(collection(item.assets[1]!))).not.toHaveProperty("crs");
    expect(renderPath(collection(item.assets[0]!))).toMatchObject({ kind: "cog", crs: expect.stringContaining("somerc") as unknown });
  });

  it("tells lon/lat GeoParquet columns from projected ones", () => {
    expect(isLonLatCrs(undefined)).toBe(true);
    expect(isLonLatCrs({ type: "GeographicCRS", name: "WGS 84" })).toBe(true);
    expect(isLonLatCrs({ type: "GeographicCRS", id: { authority: "EPSG", code: 4326 } })).toBe(true);
    expect(isLonLatCrs({ id: { authority: "OGC", code: "CRS84" } })).toBe(true);
    expect(isLonLatCrs({ type: "ProjectedCRS", id: { authority: "EPSG", code: 2056 } })).toBe(false);
  });

  it("projects with proj strings, WKT and PROJJSON alike", async () => {
    const utm = await crsConverter(knownCrs("EPSG:32633")!);
    const [x, y] = utm.forward([15, 50]);
    expect(x).toBeCloseTo(500000, 3);
    expect(y).toBeCloseTo(5538630.7, 0);
    const [lon, lat] = utm.inverse([x, y]);
    expect(lon).toBeCloseTo(15, 9);
    expect(lat).toBeCloseTo(50, 9);
    const projjson = await crsConverter({
      type: "ProjectedCRS",
      name: "WGS 84 / UTM zone 33N",
      base_crs: {
        name: "WGS 84",
        datum: {
          type: "GeodeticReferenceFrame",
          name: "World Geodetic System 1984",
          ellipsoid: { name: "WGS 84", semi_major_axis: 6378137, inverse_flattening: 298.257223563 },
        },
        coordinate_system: {
          subtype: "ellipsoidal",
          axis: [
            { name: "Geodetic latitude", abbreviation: "Lat", direction: "north", unit: "degree" },
            { name: "Geodetic longitude", abbreviation: "Lon", direction: "east", unit: "degree" },
          ],
        },
      },
      conversion: {
        name: "UTM zone 33N",
        method: { name: "Transverse Mercator", id: { authority: "EPSG", code: 9807 } },
        parameters: [
          { name: "Latitude of natural origin", value: 0, unit: "degree" },
          { name: "Longitude of natural origin", value: 15, unit: "degree" },
          { name: "Scale factor at natural origin", value: 0.9996, unit: "unity" },
          { name: "False easting", value: 500000, unit: "metre" },
          { name: "False northing", value: 0, unit: "metre" },
        ],
      },
      coordinate_system: {
        subtype: "Cartesian",
        axis: [
          { name: "Easting", abbreviation: "E", direction: "east", unit: "metre" },
          { name: "Northing", abbreviation: "N", direction: "north", unit: "metre" },
        ],
      },
    });
    expect(projjson.forward([15, 50])[1]).toBeCloseTo(y, 3);
    // Swiss LV95: the projection centre in Bern (shifted ~100 m by the datum change from WGS 84).
    const lv95 = await crsConverter(knownCrs("EPSG:2056")!);
    const [e, n] = lv95.forward([7.43958333, 46.95240556]);
    expect(Math.abs(e - 2600000)).toBeLessThan(150);
    expect(Math.abs(n - 1200000)).toBeLessThan(200);
  });
});
