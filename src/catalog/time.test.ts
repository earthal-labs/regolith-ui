// @vitest-environment node
import { describe, expect, it } from "vitest";
import { itemsAt, itemTimes, nearestIndex } from "./time";
import type { PortolanItem } from "./types";

const item = (id: string, start?: string, end?: string): PortolanItem => ({ id, url: id, start, end, assets: [], raw: {} });

describe("time helpers", () => {
  const items = [item("b", "2026-01-02T00:00:00Z"), item("a", "2026-01-01T00:00:00Z"), item("c", "2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z")];
  it("lists distinct sorted times", () => {
    expect(itemTimes(items)).toEqual(["2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z"]);
  });
  it("filters items whose range contains a time", () => {
    expect(itemsAt(items, "2026-01-02T00:00:00Z").map((i) => i.id)).toEqual(["b", "c"]);
  });
  it("finds the nearest step", () => {
    expect(nearestIndex(["2026-01-01T00:00:00Z", "2026-01-05T00:00:00Z"], "2026-01-04T00:00:00Z")).toBe(1);
  });
});
