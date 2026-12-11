import { describe, expect, it } from "vitest";
import { changelogSection, releaseProblems } from "./release.mjs";

const changelog = `# Changelog

## [Unreleased]

- Something not out yet.

## [0.2.0] - 2026-12-10

### Added

- A thing ([#12]).

## [0.1.0] - 2026-12-08

First release.

[#12]: https://example.org/12
`;

describe("release notes", () => {
  it("takes one version's section, without the heading or link references", () => {
    expect(changelogSection(changelog, "0.2.0")).toBe("### Added\n\n- A thing ([#12]).");
    expect(changelogSection(changelog, "0.1.0")).toBe("First release.");
  });

  it("doesn't confuse 0.1.0 with 0.1.01 or 10.1.0", () => {
    expect(changelogSection("## [10.1.0] - x\n\nNo\n", "0.1.0")).toBeUndefined();
    expect(changelogSection("## [0.1.01] - x\n\nNo\n", "0.1.0")).toBeUndefined();
  });

  it("refuses a version bump without notes, and never tags 0.0.0", () => {
    expect(releaseProblems("0.2.0", changelog)).toEqual([]);
    expect(releaseProblems("0.3.0", changelog)[0]).toMatch(/no "## \[0\.3\.0\]/);
    expect(releaseProblems("0.0.0", "")).toEqual([]);
    expect(releaseProblems("1.0", changelog)[0]).toMatch(/isn't x\.y\.z/);
    expect(releaseProblems("0.2.0", "## [0.2.0] - 2026-12-10\n\n")[0]).toMatch(/empty/);
  });
});

describe("README install example", () => {
  it("must pin the version being released", async () => {
    const { readmeProblems } = await import("./release.mjs");
    const readme = (v) => `"@earthal-labs/regolith-ui": "git+https://github.com/earthal-labs/regolith-ui.git#v${v}",`;
    expect(readmeProblems("0.35.0", readme("0.35.0"))).toEqual([]);
    expect(readmeProblems("0.35.0", readme("0.5.2"))[0]).toMatch(/pins v0\.5\.2/);
    expect(readmeProblems("0.35.0", "no example")[0]).toMatch(/no install example/);
    expect(readmeProblems("0.0.0", "")).toEqual([]);
  });
});
