import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearThumbnailCache, configureThumbnailCache, readThumbnail, writeThumbnail } from "./thumbnailStore";
import type { PortolanCollection } from "./types";

const collection = (id: string, raw: Record<string, unknown> = { id }) =>
  ({ id, url: `https://x/${id}/collection.json`, raw }) as unknown as PortolanCollection;
const image = (fill: string, length = 100) => `data:image/webp;base64,${fill.repeat(length)}`;
const HOUR = 3_600_000;

beforeEach(() => {
  localStorage.clear();
  configureThumbnailCache({ enabled: true, maxAgeHours: 6, keep: () => true });
});
afterEach(() => localStorage.clear());

describe("thumbnail cache between visits", () => {
  it("gives back a drawn thumbnail after a reload, fresh until maxAgeHours and stale after", () => {
    const c = collection("a");
    writeThumbnail("a@480x320", c, image("A"), 0);
    expect(readThumbnail("a@480x320", c, 5 * HOUR)).toEqual({ url: image("A"), stale: false });
    expect(readThumbnail("a@480x320", c, 7 * HOUR)).toEqual({ url: image("A"), stale: true });
  });

  it("forgets it when the collection's JSON changes (an edit or a push)", () => {
    writeThumbnail("a@480x320", collection("a", { id: "a", title: "Old" }), image("A"));
    expect(readThumbnail("a@480x320", collection("a", { id: "a", title: "New" }))).toBeNull();
  });

  it("keeps nothing for collections the app says not to keep (restricted data outlives a sign-out in storage)", () => {
    configureThumbnailCache({ keep: (c) => !c.url.includes("/restricted/") });
    const secret = { ...collection("s"), url: "https://x/restricted/s/collection.json" } as PortolanCollection;
    writeThumbnail("s", secret, image("S"));
    expect(localStorage.length).toBe(0);
    expect(readThumbnail("s", secret)).toBeNull();
  });

  it("drops the oldest entries to stay within its budget, and never touches other keys", () => {
    localStorage.setItem("someone-else", "x");
    const big = 360_000; // characters per entry: four fit the 1.5 M budget
    for (let i = 0; i < 5; i++) writeThumbnail(`k${i}`, collection(`k${i}`), image(String(i), big), i);
    expect(readThumbnail("k0", collection("k0"))).toBeNull();
    expect(readThumbnail("k1", collection("k1"))).not.toBeNull();
    expect(readThumbnail("k4", collection("k4"))?.url).toBe(image("4", big));
    expect(localStorage.getItem("someone-else")).toBe("x");
    clearThumbnailCache();
    expect(localStorage.length).toBe(1);
  });

  it("ignores anything in its keys that isn't an image entry", () => {
    localStorage.setItem("regolith-ui:thumbnail:a", JSON.stringify({ v: "x", at: 0, url: "javascript:alert(1)" }));
    expect(readThumbnail("a", collection("a"))).toBeNull();
    localStorage.setItem("regolith-ui:thumbnail:b", "{not json");
    expect(readThumbnail("b", collection("b"))).toBeNull();
  });

  it("does nothing when switched off", () => {
    configureThumbnailCache({ enabled: false });
    writeThumbnail("a", collection("a"), image("A"));
    expect(localStorage.length).toBe(0);
  });
});
