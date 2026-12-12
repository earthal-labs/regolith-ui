import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildReference, exportGroups, repoRoot, storyId, summaryOf } from "./reference.mjs";

describe("component reference", () => {
  it("is up to date with src/index.ts and the doc comments (run `pnpm reference`)", async () => {
    const files = await buildReference(repoRoot);
    for (const [path, text] of Object.entries(files)) expect(readFileSync(join(repoRoot, path), "utf8"), path).toBe(text);
  });

  it("lists every exported component and hook, each with a summary", () => {
    const entries = exportGroups(repoRoot).flatMap((g) => g.subs.flatMap((s) => s.entries));
    expect(entries.map((e) => e.name)).toContain("CopyButton");
    expect(entries.map((e) => e.name)).toContain("usePortolan");
    const blank = entries.filter((e) => !summaryOf(repoRoot, e.from, e.name)).map((e) => e.name);
    expect(blank).toEqual([]);
  });

  it("makes Storybook's ids from titles", () => {
    expect(storyId("Components/Buttons/CopyButton")).toBe("components-buttons-copybutton");
    expect(storyId("Layout/Stack and Group")).toBe("layout-stack-and-group");
  });
});
