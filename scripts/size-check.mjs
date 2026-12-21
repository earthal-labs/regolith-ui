// Bundle-size budget: builds three small apps against dist/ the way a consumer's bundler would (minified, the
// library's own dependencies left external) and fails when one grows past its budget. It proves apps pay only for what
// they import: a page with one Button must not pull in the map. Run after `pnpm build`.
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const root = resolve(import.meta.dirname, "..");
// The interface language packs, by file name (de, fr, es, pt, zh, ja, ar, hi...); dist names their chunks `de-<hash>`.
const packs = new Set(readdirSync(join(root, "src/i18n/packs")).map((f) => f.replace(/\.ts$/, "")));
const external = /^(react|react-dom|maplibre-gl|pmtiles|hyparquet|hyparquet-compressors|geotiff|proj4|lucide-react|@protomaps|@geomatico\/|@clerk\/)(\/|$)/;

// Budgets in kB, minified and gzipped, for the library's own code (React, MapLibre and the data readers are the app's
// dependencies and not counted). Set with a little headroom over v0.53.0. Raise one only with a reason in the PR.
// Splitting the time and wind layers into lazy chunks was tried and made things worse: the chunks import each other,
// and a page with one Button then pulled in 45 kB.
// v0.64.0 raised the map and explorer budgets by the English interface text (about 7 kB), which every translated
// component shares; the other languages load on their own when shown and aren't counted.
// v0.65.0 raised them again by the English text of the admin screens (about 3.5 kB): one English table serves every screen.
// v0.66.0 raised them by the basemap setting every map reads (the provider, the online guard and its English text);
// the PMTiles basemap styles are a dependency loaded only when such a basemap is shown.
// v0.68.0 raised them by the warp for rasters in other projections and its table of known systems (about 3 kB); the
// projection library itself is a dependency loaded only when such a raster is drawn.
// v0.69.0 raised the map budget by 1 kB: the catalog's viewer settings now read site settings for static sites.
// v0.70.0 raised the map and explorer budgets by 1 kB: maps translate their buttons and basemap place names.
// v0.74.0 raised the explorer's by 1 kB: item pages offer signed links to protected files.
// v0.75.0 raised the map's by 1 kB: the English strings every bundle carries grew with access tokens.
// v0.79.0 raised the map's and the explorer's by 1 kB: 29 messages that components had written in English moved into
// the English table every bundle carries, and time labels follow the interface language. The five new language packs
// load on their own, like the first three.
// v0.81.0 raised the map's and the explorer's by 1 kB: every map reads a start view (0.5 kB), and the explorer's site
// bar folds its tabs into a menu on phones and gained the Share tool and the Map tab (0.6 kB more).
// v0.83.0 raised the explorer's by 1 kB: a saved web map opens view-only, so the explorer carries the second mode
// (links in the tool bar, the address that opens the workspace, three more messages; 0.7 kB).
// v0.85.0 raised the explorer's by 1 kB: a layer that can't be drawn says why over the map and on its dataset page
// (the notice, the page's note, the legend's line and two messages; 0.5 kB where 0.2 kB was left). The TIFF header
// reader behind it (0.8 kB) is a chunk of its own, loaded only for a raster whose projection the catalog doesn't list.
const apps = [
  { name: "one button", code: `import { Button } from "@earthal-labs/regolith-ui"; export const x = Button;`, budget: 2 },
  {
    name: "map with catalog layers",
    code: `import { PortolanProvider, Map, CatalogLayers, Legend } from "@earthal-labs/regolith-ui"; export const x = [PortolanProvider, Map, CatalogLayers, Legend];`,
    budget: 87,
  },
  {
    name: "catalog explorer template",
    code: `import { CatalogExplorerApp } from "@earthal-labs/regolith-ui"; export const x = CatalogExplorerApp;`,
    // 143 since v0.78.0: reading a listed style's hosts for the online-basemaps guard, and per-language tab labels.
    // 144 since v0.79.0, 145 since v0.81.0, 146 since v0.83.0, 147 since v0.85.0: see above.
    budget: 147,
  },
  { name: "headless core", code: `import { loadCatalog } from "@earthal-labs/regolith-ui/core"; export const x = loadCatalog;`, budget: 5 },
];

const dir = mkdtempSync(join(tmpdir(), "rgl-size-"));
let failed = false;
try {
  for (const app of apps) {
    const entry = join(dir, "entry.js");
    writeFileSync(entry, app.code);
    const out = await build({
      logLevel: "silent",
      configFile: false,
      root: dir,
      resolve: {
        alias: [
          { find: /^@earthal-labs\/regolith-ui\/core$/, replacement: join(root, "dist/core.js") },
          { find: /^@earthal-labs\/regolith-ui$/, replacement: join(root, "dist/index.js") },
        ],
      },
      build: {
        write: false,
        minify: true,
        lib: { entry, formats: ["es"], fileName: "app" },
        rollupOptions: { external: (id) => external.test(id) },
      },
    });
    const chunks = (Array.isArray(out) ? out : [out]).flatMap((o) => o.output).filter((f) => f.type === "chunk");
    // The GeoTIFF worker loads only when a COG is drawn, an interface language pack only when that language is shown
    // (one at a time), and the TIFF header reader only when a raster lists no projection: none is part of the first
    // download.
    const onDemand = (c) => c.isDynamicEntry && (packs.has(c.name.split("-")[0]) || c.name.startsWith("tiffProjection"));
    const first = chunks.filter((c) => !c.fileName.includes("tiffWorker") && !onDemand(c));
    const kb = first.reduce((sum, c) => sum + gzipSync(c.code).length, 0) / 1024;
    const ok = kb <= app.budget;
    if (!ok) failed = true;
    console.log(`${ok ? "ok  " : "FAIL"} ${app.name}: ${kb.toFixed(1)} kB gzipped (budget ${app.budget} kB)`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (failed) {
  console.error("\nA bundle grew past its budget. Find what it newly pulls in, or raise the budget in scripts/size-check.mjs and say why.");
  process.exit(1);
}
