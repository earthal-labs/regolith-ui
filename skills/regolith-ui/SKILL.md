---
name: regolith-ui
description: Build map, catalog and portal apps on a Portolan catalog with the regolith-ui React library. Use when a project imports @earthal-labs/regolith-ui, or someone wants a web map, data catalog or open-data portal from a Portolan or STAC catalog in React.
---

# Building with regolith-ui

regolith-ui turns a Portolan catalog URL into a working map, catalog or portal. The catalog's own STAC metadata decides
what is drawn, so most apps need no per-dataset code. Full docs: https://earthal-labs.github.io/regolith-ui/ (one file
for agents: https://earthal-labs.github.io/regolith-ui/llms-full.txt). Live examples of every component:
https://earthal-labs.github.io/regolith-ui/gallery/.

## Set up

1. Install a release tag from git with its peers (pre-release, not yet on npm). Look up the newest tag on
   https://github.com/earthal-labs/regolith-ui/releases rather than guessing:
   `"@earthal-labs/regolith-ui": "git+https://github.com/earthal-labs/regolith-ui.git#vX.Y.Z"`, plus `maplibre-gl@^6`,
   `react@^19`, `react-dom@^19`. With pnpm, add the package to `pnpm.onlyBuiltDependencies` so it builds on install.
2. Import `@earthal-labs/regolith-ui/style.css` once.
3. Under a bundler, set MapLibre's worker: with Vite,
   `import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url"; setWorkerUrl(workerUrl);`. Without it maps fail.
4. Full-page templates need `body { margin: 0 }`. Under a Content Security Policy allow `worker-src 'self' blob:` and
   `'wasm-unsafe-eval'` in `script-src`.

## Pick the smallest thing that works

- A whole app from one URL: `CatalogExplorerApp` (map and layer list), `CatalogPortalApp` (home, catalog, item pages,
  map), `DataViewerApp`, `TimeViewerApp`, `DashboardApp`, `StoryMapApp`, `EmbedMapApp`. Each takes `catalogUrl`.
- Your own layout: wrap pieces in `PortolanProvider catalogUrl=...`; inside it `Map`, `CatalogLayers`, `CatalogBrowser`,
  `Legend`, `FeatureInfo`, `TimeSlider`, `AttributeTable` and the rest share catalog, layers, time and filters.
- A static site with no backend (GitHub Pages, a bucket): copy `starter/` from the repository and point
  `src/config.ts` at the catalog (see the static sites page).
- No React (Node, workers, tests): the headless helpers in `@earthal-labs/regolith-ui/core`.
- Find a component in the reference (https://earthal-labs.github.io/regolith-ui/reference/) before writing one. Use the
  library's `Button`, `TextField`, `Select`, `Card` and other base components instead of raw controls.

## Rules that matter

- Change how data looks in the catalog, not in code: optional `regolith:` fields set time series, joins, animation,
  wind, default symbology and access (see the catalog conventions page).
- Check a catalog with `npx regolith-check-catalog https://host/catalog.json`: the host must allow cross-origin reads
  and byte ranges, and a raster outside Web Mercator must list its projection (`proj:code`) to be drawn.
- Style with `--rgl-*` CSS custom properties or the ready-made themes, never by overriding internal class rules.
- Sign-in components (`AuthAdapter`, `/oidc`) only decide what to show. They never protect data: the server that
  serves the catalog must check who is asking. Sign private requests with the `fetch` and `transformRequest` props.
- Backends for portal pages and saved web maps plug in through `PortalAdapter` (`createHttpPortal`,
  `createMemoryPortal` for demos) and `WebMapAdapter`.
- Render catalog text as text. COGs draw in Web Mercator; large vector data should be PMTiles, not GeoParquet.
