import { describe, expect, it } from "vitest";
import { describeChanges, parseVersions } from "./ItemHistory";

describe("parseVersions", () => {
  it("lists Portolan's versions newest first, with sizes and the current one marked", () => {
    const out = parseVersions({
      current_version: "1.0.1",
      versions: [
        { version: "1.0.0", created: "2026-01-01T00:00:00Z", changes: ["parks.parquet"], assets: { a: { size_bytes: 10 } } },
        {
          version: "1.0.1",
          created: "2026-02-01T00:00:00Z",
          changes: ["parks.thumb.jpg"],
          assets: { a: { size_bytes: 10 }, b: { size_bytes: 5 } },
          message: " Fix ",
        },
        { version: 2, created: "x" },
      ],
    });
    expect(out).toEqual([
      { version: "1.0.1", created: "2026-02-01T00:00:00Z", changes: ["parks.thumb.jpg"], size: 15, message: "Fix", current: true },
      { version: "1.0.0", created: "2026-01-01T00:00:00Z", changes: ["parks.parquet"], size: 10 },
    ]);
  });

  it("answers null for anything that isn't a version log", () => {
    expect(parseVersions(null)).toBeNull();
    expect(parseVersions({ versions: "no" })).toBeNull();
  });

  it("says what changed in plain words", () => {
    expect(describeChanges(["parks.parquet"])).toMatch(/Data/);
    expect(describeChanges(["parks.thumb.jpg"])).toMatch(/Thumbnail/);
  });
});
