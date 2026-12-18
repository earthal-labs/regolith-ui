#!/usr/bin/env node
// Releases are cut by merging, not by hand: when main's package.json has a version with no tag yet, the Release workflow
// (.github/workflows/release.yml) tags that commit vX.Y.Z and publishes a GitHub release with the CHANGELOG section.
//
//   node scripts/release.mjs check    # in `pnpm check`: the version has a CHANGELOG section and the README's install
//                                     # example and the static site starter pin it (fails the PR otherwise)
//   node scripts/release.mjs version  # prints the version
//   node scripts/release.mjs notes    # prints the CHANGELOG section for the version (the release notes)
import { readFileSync } from "node:fs";
import { changelogSection, readmeProblems, releaseProblems } from "./lib/release.mjs";

const version = JSON.parse(readFileSync("package.json", "utf8")).version ?? "0.0.0";
const changelog = readFileSync("CHANGELOG.md", "utf8");
const readme = readFileSync("README.md", "utf8");
const starter = readFileSync("starter/package.json", "utf8");

switch (process.argv[2]) {
  case "check": {
    // The static site starter installs the library by tag too: it must name the release being cut.
    const starterProblems = readmeProblems(version, starter).map((p) => p.replace(/^README\.md/, "starter/package.json"));
    const problems = [...releaseProblems(version, changelog), ...readmeProblems(version, readme), ...starterProblems];
    for (const p of problems) console.error(p);
    if (problems.length) process.exit(1);
    console.log(version === "0.0.0" ? "No release version yet." : `v${version} has release notes.`);
    break;
  }
  case "version":
    console.log(version);
    break;
  case "notes":
    console.log(changelogSection(changelog, version) ?? "");
    break;
  default:
    console.error("Usage: node scripts/release.mjs check|version|notes");
    process.exit(1);
}
