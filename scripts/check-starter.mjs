// Builds the static site starter (starter/) the way someone who copies it would, against this checkout's dist/
// instead of a release tag, and checks the output is a static site that works from any folder. Its behaviour (loads a
// catalog, hides what needs a backend) is tested by starter/src/App.test.tsx. Run after `pnpm build`.
//
//   node scripts/check-starter.mjs [out-dir]
//
// With an out-dir the built site is kept there: the Pages workflow publishes it as the live demo.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "vite";

const root = resolve(import.meta.dirname, "..");
const starter = join(root, "starter");
const keep = process.argv[2] ? resolve(process.argv[2]) : undefined;
const outDir = keep ?? mkdtempSync(join(tmpdir(), "rgl-starter-"));
const fail = (message) => {
  console.error(`FAIL starter: ${message}`);
  process.exitCode = 1;
};

try {
  await build({
    logLevel: "error",
    // The starter's own config (relative paths, the React plugin), with the library swapped for this checkout.
    configFile: join(starter, "vite.config.ts"),
    root: starter,
    resolve: {
      alias: [
        { find: /^@earthal-labs\/regolith-ui\/style\.css$/, replacement: join(root, "dist/regolith-ui.css") },
        { find: /^@earthal-labs\/regolith-ui$/, replacement: join(root, "dist/index.js") },
      ],
    },
    build: { outDir, emptyOutDir: true },
  });
  const html = readFileSync(join(outDir, "index.html"), "utf8");
  const assets = existsSync(join(outDir, "assets")) ? readdirSync(join(outDir, "assets")) : [];
  if (!/src="\.\/assets\/[^"]+\.js"/.test(html)) fail("index.html must load its script from ./assets/ (a relative path), so the site works from any folder");
  if (!assets.some((f) => f.endsWith(".css"))) fail("no stylesheet in the build");
  if (!assets.some((f) => /maplibre-gl-worker.*\.m?js$/.test(f))) fail("MapLibre's worker isn't in the build");
  if (!existsSync(join(outDir, ".nojekyll"))) fail("public/.nojekyll is missing (GitHub Pages would hide files starting with _)");
  if (!process.exitCode) console.log(`ok   starter: builds to a static site (${assets.length} assets)`);
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
} finally {
  if (!keep) rmSync(outDir, { recursive: true, force: true });
}
