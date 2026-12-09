#!/usr/bin/env node
// Installs this repository the way a consumer does with a git dependency
// (git+file://<repo>#<commit>), with pnpm's store inside a node_modules folder
// like pnpm/action-setup's default. That runs the `prepare` build from a path
// under node_modules, which is where non-portable declarations break (#7) and
// where a missing build step shows up (#4).
//
// Tests the committed HEAD, not uncommitted changes.
// Usage: node scripts/check-git-install.mjs [commit]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repo = resolve(import.meta.dirname, "..");
const commit = process.argv[2] ?? execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
const work = mkdtempSync(join(tmpdir(), "rgl-git-install-"));
const app = join(work, "app");
const store = join(work, "node_modules", ".bin", "store");

try {
  mkdirSync(app, { recursive: true });
  writeFileSync(
    join(app, "package.json"),
    JSON.stringify({
      name: "git-install-check",
      private: true,
      dependencies: {
        "@earthal-labs/regolith-ui": `git+file://${repo}#${commit}`,
        react: "^19",
        "react-dom": "^19",
        "maplibre-gl": "^6",
      },
      pnpm: { onlyBuiltDependencies: ["@earthal-labs/regolith-ui"] },
    }),
  );
  console.log(`Installing ${commit.slice(0, 7)} from git with the store at ${store}`);
  execFileSync("pnpm", ["install", "--store-dir", store, "--config.confirmModulesPurge=false"], { cwd: app, stdio: "inherit" });

  const dist = join(app, "node_modules", "@earthal-labs", "regolith-ui", "dist");
  const expected = ["index.js", "index.d.ts", "core.js", "core.d.ts", "clerk.js", "clerk.d.ts", "oidc.js", "oidc.d.ts", "regolith-ui.css"];
  const missing = expected.filter((f) => !existsSync(join(dist, f)));
  if (missing.length) {
    console.error(`Git install is missing dist files: ${missing.join(", ")}`);
    process.exitCode = 1;
  } else {
    console.log("Git install built dist/ with every entry point.");
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
