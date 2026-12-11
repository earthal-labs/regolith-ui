// Build the public component gallery: Storybook plus a demo catalog served next to it, so every story (time slider,
// animated rasters, wind) works for anyone who opens it, with no catalog of their own.
//
//   node scripts/build-gallery.mjs <path/to/portolan-reference> [out-dir]
//
// The reference catalog is examples/catalog/portolan-reference in github.com/portolan-sdi/portolan-spec (the Gallery
// workflow clones a pinned commit). The dated demo data starts at the hour of the build, so the workflow rebuilds weekly.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const reference = process.argv[2] && resolve(process.argv[2]);
const out = resolve(process.argv[3] ?? "storybook-static");
if (!reference || !existsSync(`${reference}/catalog.json`)) {
  console.error("Usage: node scripts/build-gallery.mjs <path/to/portolan-reference> [out-dir]");
  process.exit(1);
}

const run = (command, args, env = {}) => {
  const result = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

// Paths are relative to the gallery page, so it works at any address (github.io, a custom domain, localhost).
run("pnpm", ["exec", "storybook", "build", "-o", out], {
  STORYBOOK_CATALOG_URL: "demo/ref/catalog.json",
  STORYBOOK_TS_CATALOG_URL: "demo/catalog.json",
});

const demo = `${out}/demo`;
rmSync(demo, { recursive: true, force: true });
// A real copy, not a link: static hosts don't follow symlinks.
cpSync(reference, `${demo}/ref`, { recursive: true, filter: (path) => !path.endsWith("AGENTS.md") });
run(process.execPath, ["scripts/make-time-catalog.mjs", demo, `${demo}/ref`]);
console.log(`Gallery in ${out}: serve it with node scripts/serve-static.mjs ${out} 6006`);
