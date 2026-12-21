// A layer that is on but can't be drawn has to say why, in every template: the reason shows in `MapProblems`, which
// each template that draws a map of its own mounts beside its layers. This test reads the templates and fails on a
// `<Map>` without it, so a new map template can't go back to failing without a word.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = import.meta.dirname;
const withMap = readdirSync(dir)
  .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
  .filter((file) => /<Map[\s>]/.test(readFileSync(join(dir, file), "utf8")));

describe("templates with a map of their own", () => {
  it("are the four the library has", () => {
    expect(withMap.sort()).toEqual(["AppFrame.tsx", "EmbedMapApp.tsx", "MapWorkbench.tsx", "StoryMapApp.tsx"]);
  });

  it.each(withMap)("%s says why a layer isn't drawn", (file) => {
    expect(readFileSync(join(dir, file), "utf8")).toMatch(/<MapProblems[\s/>]/);
  });
});
