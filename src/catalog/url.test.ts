import { describe, expect, it } from "vitest";
import { resolveHref, safeHref } from "./url";

describe("safeHref", () => {
  it("keeps web, mail, cloud storage and relative links", () => {
    for (const url of ["https://example.org/a.json", "http://x/y", "mailto:data@example.org", "s3://bucket/key.tif", "./readme.md", "/catalog.json"])
      expect(safeHref(url)).toBe(url);
  });

  it("drops script and data links, whatever their case or padding", () => {
    for (const url of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:x"])
      expect(safeHref(url)).toBeUndefined();
    expect(safeHref(resolveHref("javascript:alert(1)", "https://example.org/catalog.json"))).toBeUndefined();
  });
});
