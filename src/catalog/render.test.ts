import { describe, expect, it } from "vitest";
import { formatLabel } from "./render";
import type { PortolanAsset } from "./types";

const asset = (href: string, type?: string, title?: string): PortolanAsset => ({ key: "a", href, type, title, roles: ["data"], raw: { href } });

describe("formatLabel", () => {
  it("names common formats instead of showing MIME types", () => {
    expect(formatLabel(asset("x.gpkg", "application/geopackage+sqlite3"))).toBe("GeoPackage");
    expect(formatLabel(asset("x.fgb"))).toBe("FlatGeobuf");
    expect(formatLabel(asset("x.geojson", "application/geo+json"))).toBe("GeoJSON");
    expect(formatLabel(asset("ne_50m.zip", "application/zip", "zipped Shapefile"))).toBe("Shapefile (zip)");
    expect(formatLabel(asset("x.zip", "application/zip"))).toBe("ZIP");
    expect(formatLabel(asset("x.csv"))).toBe("CSV");
    expect(formatLabel(asset("x.bin", "application/x-foo"))).toBe("X-FOO");
  });
});
