# regolith-ui

React components that turn a [Portolan](https://github.com/portolan-sdi/portolan-spec) catalog URL into a working map:
a catalog browser, layers drawn straight from PMTiles, COG and GeoParquet files, legends, a time slider,
click-for-details and download links. Everything shown comes from the catalog's own STAC metadata, so the same
components work on any Portolan catalog without per-dataset code.

It is the map layer of [Regolith](https://www.earthallabs.com/regolith), Earthal Labs' serverless GIS, and it is meant
to be useful to anyone who publishes a Portolan catalog.

> **Status: v0, pre-release.** The API will change before 1.0. Not yet published to npm.

## Use it

```bash
pnpm add @earthal-labs/regolith-ui maplibre-gl react react-dom
```

```tsx
import { CatalogBrowser, CatalogLayers, DownloadPanel, FeatureInfo, Legend, Map, PortolanProvider } from "@earthal-labs/regolith-ui";
import "@earthal-labs/regolith-ui/style.css";

export function CatalogViewer() {
  return (
    <PortolanProvider catalogUrl="https://data.source.coop/portolan-mirrors/portolan-spec-examples/portolan-reference/main/catalog.json">
      <CatalogBrowser />
      <div style={{ height: 500 }}>
        <Map>
          <CatalogLayers />
          <FeatureInfo />
        </Map>
      </div>
      <Legend />
      <DownloadPanel />
    </PortolanProvider>
  );
}
```

**Bundlers and the MapLibre worker.** MapLibre GL JS 6 loads its worker from next to its own module, which a bundler
moves. Point it at the real file once at start-up. With Vite:

```ts
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
setWorkerUrl(workerUrl);
```

## What's in it

| Piece | What it does | Reads from the catalog |
| --- | --- | --- |
| `PortolanProvider` | Loads the catalog tree; holds visible collections, chosen styles, current time and the map | `child` and `item` links |
| `CatalogBrowser` | Collections grouped by sub-catalog: thumbnail, description, show/hide, style picker, zoom-to, search | titles, thumbnails, extents, `style` assets |
| `Map` | MapLibre map with an OpenFreeMap basemap (`basemap={null}` for none); falls back to blank if the basemap fails | |
| `CatalogLayers`, `CollectionLayer` | Draw collections the way the spec says: the `visual` asset first, otherwise the source data | asset roles and types, `proj:code` |
| `PMTilesLayer`, `COGLayer`, `GeoParquetLayer` | The three render paths, also usable on their own with a URL | MapLibre style JSON, PMTiles metadata |
| `Legend` | Categories (`match`), class breaks (`step`), ramps (`interpolate`) from the style actually drawn; raster classes | style layers, `classification:classes` |
| `TimeSlider` | Step or play through dates from a collection's items, or a list you pass | item `datetime` / `start_datetime` |
| `FeatureInfo` | Click a feature for its attributes, with column descriptions as hints | `table:columns` |
| `DownloadPanel` | Files for what's in view, with format and size; items in view at the current time | asset hrefs, `file:size`, bboxes |

Hooks: `usePortolan`, `useCollection`, `useItems`, `useMap`.

**Headless core.** `@earthal-labs/regolith-ui/core` has the catalog loader, render-path choice, style preparation,
legend builder and time helpers as plain TypeScript, with no React or map. It runs in Node, workers and tests.

**Theming.** Classes are prefixed `rgl-`. Override the `--rgl-*` custom properties (font, colours, radius) to match your
site. See `src/styles.css`.

**Private catalogs.** Pass `fetch` (for catalog JSON) and `transformRequest` (for MapLibre tile requests) to
`PortolanProvider` to sign URLs or add tokens.

## Limits in v0

- **COGs must be Web Mercator (EPSG:3857)** to draw: the browser COG plugin doesn't reproject. Portolan's multi-scene
  collections publish a 3857 `overview` as their `visual` asset, so those draw. Other COGs are listed with downloads,
  and the browser says why they can't be drawn.
- **Continuous raster colour ramps** wait for the Portolan spec, where raster styling is still open. COGs draw in their
  own colours or colour table.
- **GeoParquet is read whole** in the browser, which suits files of a few MB. Large vector data should ship PMTiles.
- Changing `basemap` after the map mounts isn't supported yet. Style `glyphs` and `sprite` come from the basemap, so a
  catalog style with text labels needs a basemap that has glyphs.

## Develop

```bash
pnpm install
pnpm dev                 # Storybook at http://localhost:6006, against the public reference catalog
pnpm check               # typecheck + unit tests + library build
pnpm build-storybook
```

Unit tests run against the reference catalog's JSON in `test/fixtures`. To try everything in a real browser without
network access to the public catalog, serve a local copy (with its data files) and point Storybook at it:

```bash
node scripts/serve-static.mjs path/to/portolan-reference 8787 &
STORYBOOK_CATALOG_URL=http://localhost:8787/catalog.json pnpm build-storybook
node scripts/serve-static.mjs storybook-static 6006 &
pnpm smoke               # every story, desktop + mobile: no errors, axe WCAG 2.2 AA, screenshots in .artifacts/screens
```

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
