# Getting started

## Install

The library is in pre-release. Install a release tag from git, with MapLibre GL JS and React beside it. With pnpm 10, allow
the package's `prepare` script, which builds it on install:

```json
{
  "dependencies": {
    "@earthal-labs/regolith-ui": "git+https://github.com/earthal-labs/regolith-ui.git#v0.85.0",
    "maplibre-gl": "^6",
    "react": "^19",
    "react-dom": "^19"
  },
  "pnpm": { "onlyBuiltDependencies": ["@earthal-labs/regolith-ui"] }
}
```

Keep the `git+https://` address. pnpm can write a GitHub dependency into the lockfile as an SSH address
(`git@github.com:...`), for example after it was added as `github:` or with SSH credentials on the machine; a CI runner
without an SSH key then fails to install. After changing the version, check `pnpm-lock.yaml` names the package by an
`https://` URL.

## Set up

Import the stylesheet once, and tell MapLibre where its worker is (a bundler moves it). With Vite:

```ts
import "@earthal-labs/regolith-ui/style.css";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

setWorkerUrl(workerUrl);
```

A site with more than one page needs this on each: keep it in one module that every page's entry imports first, as
the starter's `src/setup.ts` does.

The full-page templates fill the window: give the page no margin (`body { margin: 0 }`), or the browser's default
8 px shows as a white edge around them.

Under a Content Security Policy, allow `worker-src 'self' blob:` and `'wasm-unsafe-eval'` in `script-src`: animated
rasters and wind decode their frames in a worker, and COGs decode with WebAssembly. Without the worker everything still
draws, but playback stutters.

## Your first map

A whole app from a catalog URL:

```tsx
import { CatalogExplorerApp } from "@earthal-labs/regolith-ui";

export const App = () => <CatalogExplorerApp catalogUrl="https://example.org/catalog.json" />;
```

Or the pieces, composed your way. Everything inside a `PortolanProvider` shares the catalog, the visible layers, their
order, styles and filters, the time and the map:

```tsx
import { CatalogBrowser, CatalogLayers, FeatureInfo, Legend, Map, Panel, PortolanProvider, Stack } from "@earthal-labs/regolith-ui";

export function Viewer() {
  return (
    <PortolanProvider catalogUrl="https://example.org/catalog.json">
      <Stack>
        <Panel heading="Data">
          <CatalogBrowser />
        </Panel>
        <div style={{ height: 500 }}>
          <Map>
            <CatalogLayers />
            <FeatureInfo />
          </Map>
        </div>
        <Legend />
      </Stack>
    </PortolanProvider>
  );
}
```

The entry points are `@earthal-labs/regolith-ui` (everything), `/core` (the headless helpers, no React: they run in
Node, workers and tests), `/oidc` (sign-in with any OpenID Connect provider), `/clerk` and `/style.css`.

## Theming

Every class starts with `rgl-`, every component takes `className`, and every colour, size, space, radius and shadow is a
`--rgl-*` custom property. Override them on `:root`, or on any wrapper to theme one part of a page:

```css
:root {
  --rgl-font: "Inter", system-ui, sans-serif;
  --rgl-accent: #0f766e;
  --rgl-accent-hover: #115e59;
  --rgl-accent-soft: #e6f4f2;
  --rgl-radius: 8px;
}
```

The gallery's [Foundations](https://earthal-labs.github.io/regolith-ui/gallery/?path=/story/foundations--colours) page lists every token with its value. `brandColorVars(accent)` works out the hover and soft shades of an accent
for you, keeping text on it readable. The gallery's [Theming guide](https://earthal-labs.github.io/regolith-ui/gallery/?path=/docs/theming-guide--docs) goes further: three ready-made themes (a space agency, glass, US federal) you
switch on with one class, typed theme objects (`themeStyle`, `themeCss`) and the tokens for page, glass surfaces and
headings. Pages keep their content in a centred column 80rem wide; set `--rgl-page-width` (`none` for the whole window)
to change it.

## Catalogs, sign-in and backends

- **What the catalog says decides what is drawn.** Standard STAC and Portolan metadata come first; a few optional
  `regolith:` fields add time series, joined tables, animation, wind, default symbology and access rules. They are all
  in [catalog conventions](catalog-conventions.md).
- **Private catalogs.** Pass `fetch` (catalog JSON) and `transformRequest` (map tiles) to `PortolanProvider` or any
  template to sign requests.
- **Sign-in** works with any provider through a small `AuthAdapter`; `/oidc` and `/clerk` include ready-made ones. The
  components only decide what to show: **they never protect data**. The server that serves the catalog must check who
  is asking.
- **Portal pages** (members, groups, sharing, the site) talk to a backend through a `PortalAdapter`:
  `createHttpPortal` speaks the [portal API](portal-api.md),
  and `createMemoryPortal` runs in the browser for demos and tests. **Web maps** save through a `WebMapAdapter` the same
  way ([web map API](webmap-api.md)).
- **Languages.** The interface comes in nine languages, Arabic right to left among them, and translated copies of the catalog
  (Portolan's alternate-language trees) add to the language menu in every template's header ([translations](translations.md)).
- **Hosting.** Browsers read the catalog straight from its server, which must allow cross-origin reads and byte ranges.
  `npx regolith-check-catalog https://your.host/catalog.json` (or `checkCatalog` from `/core`) says what is missing.

## Finding a component

[Reference](reference.md) lists every component and hook with one line each and a link to its page. Each
page's props table says what every prop does and its default.

## Limits in v0

- COGs in another projection than Web Mercator draw from one overview, warped in the browser ([projections](projections.md)). A
  single-band COG needs band `statistics` or `render:rescale` to be coloured.
- GeoParquet is read whole in the browser, which suits files of a few MB (charts, filters and the map stop at 25 MB by
  default). Past that, `AttributeTable` reads the file in parts over ranged requests: a page of rows at a time, and
  for a search or a sort only the columns it needs, up to 100 MB a search or sort (`maxQueryBytes`). It doesn't follow
  the map's filters or view there, and the map needs PMTiles. Ship large vector data as PMTiles.
- A joined table is read once per page; a few hundred thousand rows is fine, tens of millions is not.
- `Measure` is pointer-only, and the `basemap` prop is read once (switch at run time with `BasemapGallery`).
- The default basemap and `PlaceSearch` are outside services that see visitors' IP addresses;
  both can be replaced. What the library sends and keeps is in
  [SECURITY.md](../SECURITY.md).
