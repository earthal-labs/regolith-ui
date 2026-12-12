# regolith-ui

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/regolith-ui-logo-dark.svg" />
  <img src="docs/brand/regolith-ui-logo.svg" alt="" width="280" />
</picture>

React components that turn a [Portolan](https://github.com/portolan-sdi/portolan-spec) catalog URL into a working map.

The catalog browser, layers drawn straight from PMTiles, COG and GeoParquet files, legends, a time slider, item pages,
click-for-details and downloads all come from the catalog's own STAC metadata, so the same components work on any
Portolan catalog without per-dataset code. It is the map layer of [Regolith](https://www.earthallabs.com/regolith),
Earthal Labs' serverless GIS, and it is meant to be useful to anyone who publishes a Portolan catalog.

**[Explore the component gallery](https://earthal-labs.github.io/regolith-ui/)**: every component and template, live.

## Status

v0, pre-release: the API will change before 1.0. Not published to npm yet; install a tagged release from git.
Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Use

Install a release tag from git in your `package.json`. With pnpm 10, allow the package's `prepare` script, which builds `dist/` on install:

```json
{
  "dependencies": {
    "@earthal-labs/regolith-ui": "git+https://github.com/earthal-labs/regolith-ui.git#v0.55.0",
    "maplibre-gl": "^6",
    "react": "^19",
    "react-dom": "^19"
  },
  "pnpm": { "onlyBuiltDependencies": ["@earthal-labs/regolith-ui"] }
}
```

A whole app from a catalog URL, or the pieces composed yourself:

```tsx
import { CatalogBrowser, CatalogExplorerApp, CatalogLayers, DownloadPanel, FeatureInfo, Legend, Map, PortolanProvider } from "@earthal-labs/regolith-ui";
import "@earthal-labs/regolith-ui/style.css";

export const Explorer = () => <CatalogExplorerApp catalogUrl="https://example.org/catalog.json" />;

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

**Content Security Policy.** Animated rasters and wind decode their GeoTIFF frames in a background worker that the
library starts from a `blob:` URL, so allow `worker-src 'self' blob:`. Without it they decode on the main thread
instead: everything still draws, but playback stutters while each step is read.

Entry points: `@earthal-labs/regolith-ui` (components), `/core` (headless helpers, no React), `/clerk` (Clerk adapter),
`/oidc` (any OpenID Connect provider) and `/style.css`.

## What's in it

Inspired by the widget sets of GIS app builders: structural pieces to lay out an app, map tools, data tools, and
whole template apps, all driven by the catalog.

**Templates** (a whole app from a catalog URL). They all take the same base options (`AppBaseProps`): `catalogUrl`,
`title`, `subtitle`, `logo`, `fetch`, `transformRequest` and `auth`. Pass `auth` to any of them for a user menu,
lock badges and signed catalog requests.

| Template             | For                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `CatalogExplorerApp` | Browsing a whole catalog: an action bar of tools beside the map. With `webMaps`, a map viewer that saves web maps.   |
| `DataViewerApp`      | Publishing one dataset: map, legend, filter, and tabs for table, details and downloads.                              |
| `TimeViewerApp`      | Forecasts and time series: a map driven by a time slider, with files for the current time.                           |
| `CatalogPortalApp`   | An open-data portal: a searchable data marketplace, an item page for each dataset, and a map view. Optional sign-in. |
| `DashboardApp`       | At-a-glance page for one dataset: search, filter, map, and headline figures and charts that follow the view.         |
| `StoryMapApp`        | A story told in chapters beside the map; each sets the view, layers and time as it scrolls in.                       |
| `EmbedMapApp`        | A bare map for an iframe on another site; `EmbedButton` writes the code for the current view.                        |

**Catalog and map**

| Piece                                         | What it does                                                                                                                                                                                                                   | Reads from the catalog                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `PortolanProvider`                            | Loads the catalog tree; shares visible layers and their order, opacity, filters, styles, basemap, time and the map                                                                                                             | `child` and `item` links                          |
| `CatalogBrowser`                              | Compact collection rows in collapsible groups: thumbnail, kind and size, an on/off switch, a menu (details, zoom to), search; details open in place                                                                            | titles, thumbnails, extents, `style` assets       |
| `Map`                                         | MapLibre map with an OpenFreeMap basemap (`basemap={null}` for none); falls back to blank if the basemap fails; `controls` adds fullscreen and my-location                                                                     |                                                   |
| `CatalogLayers`, `CollectionLayer`            | Draw collections the way the spec says: the `visual` asset first, otherwise the source data                                                                                                                                    | asset roles and types, `proj:code`                |
| `PMTilesLayer`, `COGLayer`, `GeoParquetLayer` | The three render paths, also usable on their own with a URL                                                                                                                                                                    | MapLibre style JSON, PMTiles metadata             |
| `CollectionGallery`                           | The catalog as a grid of cards with search, for a portal's home page                                                                                                                                                           | titles, thumbnails, descriptions                  |
| `Legend`                                      | Categories (`match`), class breaks (`step`), ramps (`interpolate`) from the style actually drawn; raster classes                                                                                                               | style layers, `classification:classes`            |
| `TimeSlider`, `CatalogTimeSlider`             | A play button and slider with short labels ("Wed 10", "Wed 10, 3 PM") to step or play through dates from a collection's items, or a list you pass; `CatalogTimeSlider` appears only when a visible collection is a time series | item `datetime` / `start_datetime`                |
| `PeriodTimeSlider`                            | Two levels of time: days (or months, years) as a toggle group, then the steps inside the chosen one, with an optional "All day" summary view                                                                                   | items covering a whole period are its summaries   |
| `TimeSeriesLayer`                             | One time step at a time with the next steps loading in the background and a cross-fade; `CollectionLayer` uses it for collections with dated items                                                                             | item assets                                       |
| `AnimatedRasterLayer`                         | A smooth loop through single-band COG items, blended on the GPU; used for collections marked `regolith:animate`                                                                                                                | `regolith:animate`, `regolith:zoom`, raster bands |
| `WindLayer`                                   | Wind as flowing streaks, alone or over a field coloured by speed or gusts; for collections with `regolith:wind`                                                                                                                | `regolith:wind`, raster bands                     |
| `FeatureInfo`                                 | Click a feature for its attributes (joined values first) under its name, labelled with column titles, and its values over time; docks as a sheet on phones                                                                     | `table:columns`, `regolith:join`                  |
| `HoverInfo`, `FeatureTimeline`                | A feature's name and value next to the mouse; one feature's values over time as an accessible bar chart                                                                                                                        | the styled column, `unit` on columns              |
| `CompareMaps`                                 | Two maps kept in step to compare layers: drag a divider across them, or see them side by side; a layer picker on each side, one time slider for both                                                                           |                                                   |
| `MapScope`                                    | A second map inside the same provider: shares catalog, time and styles, keeps its own map and drawn layers (used by `CompareMaps`)                                                                                             |                                                   |
| `PointForecast`                               | Click a spot to chart every forecast layer there over time, with a table of each step                                                                                                                                          |                                                   |
| `PlaceSearch`                                 | Go to an address or place, with a pluggable `Geocoder` (Photon by default, biased to the view)                                                                                                                                 |                                                   |
| `CatalogUpdateNotice`                         | A quiet note when `PortolanProvider`'s `refresh` brings newer data                                                                                                                                                             |                                                   |
| `DownloadPanel`                               | Files for what's in view, with format and size; items in view at the current time                                                                                                                                              | asset hrefs, `file:size`, bboxes                  |

**Map tools**

| Piece                         | What it does                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LayerList`                   | The layers on the map, top first: drag to reorder, hide; ⋯ menu for Zoom to, Rename, Symbology, Opacity, Remove; `choices` adds on/off switches that keep each layer in place  |
| `SymbologyPanel`              | Restyle a layer live: one colour, unique values, classes (natural breaks, quantile, ...) or a ramp by field; raster stretch or classes; wind streaks by speed or another layer |
| `BasemapGallery`              | Switch basemap (OpenFreeMap Light, Streets, Bright, or none); data layers, filters and opacity carry over                                                                      |
| `Bookmarks`                   | Fixed named extents, plus views people save (optionally kept in localStorage)                                                                                                  |
| `Measure`                     | Distance and area by clicking the map, metric or imperial                                                                                                                      |
| `Coordinates`                 | Pointer longitude/latitude and zoom, for a map corner                                                                                                                          |
| `ExportImage`                 | Download the current map view as PNG                                                                                                                                           |
| `ShareButton`, `UrlStateSync` | Keep view, layers and time in the URL hash, and copy a link to it                                                                                                              |

**Data tools**

| Piece            | What it does                                                                                                                                                                          | Reads from the catalog                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `FieldsTable`    | A collection's columns (name, type, description) as a compact table                                                                                                                   | `table:columns`                            |
| `CollectionInfo` | Description, keywords, licence, providers, time and extent, columns, README and source links                                                                                          | the collection's STAC metadata             |
| `FeatureFilter`  | Build attribute conditions (is, contains, greater than...) that filter the map and the table                                                                                          | `table:columns` names, types, descriptions |
| `AttributeTable` | Sortable, searchable, paged rows of the GeoParquet data; only-in-view; zoom to a row; follows the filter                                                                              | the `data` GeoParquet asset                |
| `ItemDetails`    | A portal-style item page: header with thumbnail and "Open in map", tabs for overview, fields, data and files, and a side column of facts and GIS URLs                                 | everything above                           |
| `DataUrls`       | Copyable URLs to use the data in desktop GIS or code: the STAC collection and each data file, with short how-tos                                                                      | collection URL, asset hrefs                |
| `FeatureSearch`  | Type-ahead search over attribute values (a WAI-ARIA combobox); picking a result zooms to it                                                                                           | the `data` GeoParquet asset                |
| `Chart`          | Bar chart of a column: counts or a total/average per category, or a histogram; drawn as a table so the numbers are readable by everyone; follows the filter and, optionally, the view | `table:columns` types                      |
| `SummaryStats`   | Headline figures: feature count, total, average, smallest, largest; follows the filter and, optionally, the view                                                                      | the `data` GeoParquet asset                |

`useFeatureRows(collectionId)` is the hook behind these: the GeoParquet rows, kept in step with the shared filter. Use it for your own widgets.

**Layout**

| Piece                       | What it does                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `Shell`, `HeaderBar`        | The app frame: header, start and end columns, bottom strip; stacks under the map on phones |
| `ActionBar`, `ActionPanels` | A toolbar of icon actions, each opening its panel (a widget controller)                    |
| `Panel`                     | Titled container with close, collapse and footer                                           |
| `Tabs`                      | WAI-ARIA tabs with arrow-key navigation                                                    |
| `MapOverlay`                | Put any component in a map corner, stacked with MapLibre's controls                        |
| `Notice`, `Loader`          | Status messages and a labelled spinner                                                     |
| `Banner`, `SiteBanner`      | A full-width notice strip; `SiteBanner` is the organization's own, under the site bar      |

**Data discovery** (a catalog as a marketplace)

| Piece                                                        | What it does                                                                                                                                                                           | Reads from the catalog                                               |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `DataCatalog`                                                | Search, filters with counts (type, category, provider, tag, licence), sort, grid or list of dataset cards, skeletons while loading, an empty state                                     | `providers`, `contacts`, `keywords`, `license`, `created`, `updated` |
| `DatasetCard`                                                | One dataset: image, kind, the publisher's avatar and name, title, its summary (`regolith:summary`, or the description's first sentence), tags, and "Published/Updated …". Plain values |                                                                      |
| `CatalogHero`                                                | The top of a catalog page: title, a big search, topic shortcuts and headline numbers on a dark band                                                                                    |                                                                      |
| `FacetGroup`                                                 | One filter: checkboxes with counts and "Show all"                                                                                                                                      |                                                                      |
| `discover`, `facetOptions`, `datasetFacts`, `freshnessLabel` | The headless logic behind them, also in `/core`                                                                                                                                        |                                                                      |

**Feedback and states**: `ProgressBar` (determinate, indeterminate, success, error), `Spinner`, `Avatar` and
`AvatarGroup` (initials with a steady colour, or a picture), `ToastProvider` and `useToast` (alerts that close themselves and
pause on hover; errors stay), `ConfirmDialog` (busy while it runs, shows why it failed), `TextField` and `InputMessage` (hint,
checking, valid, warning, invalid), `ActionButton` (busy, then done or failed), `Chip` (tag, toggle, removable, status),
`Skeleton` and `EmptyState`.

**UI building blocks** (no catalog needed): `Button` (secondary, primary, quiet, danger; three sizes; loading), `IconButton`, `ButtonLink`, `CopyButton`, `Card`, `SearchBox`, `Thumbnail` (image with a placeholder when it is missing or fails), `CopyField` (and the `useCopy` hook), `Switch`, `Dropdown` (menu button), `Accordion`, `Flow` (drill in and back),
`SegmentedControl`, `Dialog` (native `<dialog>`), `Tooltip`. All keyboard-operable, following the WAI-ARIA patterns.

Hooks: `usePortolan`, `useCollection`, `useItems`, `useMap`.

Thumbnails: a collection without a thumbnail asset gets one drawn from its data, which is kept in the browser between
visits. `configureThumbnailCache({ keep })` limits what is kept (keep only public datasets when some are restricted), and
`clearThumbnailCache()` empties it. A catalog that ships its own thumbnail assets costs visitors nothing to draw.

**Catalog conventions.** Time series, joined tables, animated rasters, zoom hand-offs, the explorer's opening view,
access rules and column titles all come from the catalog. Standard STAC and Portolan metadata come first, plus a few
optional `regolith:` fields. Every one is listed in [docs/catalog-conventions.md](docs/catalog-conventions.md).

**Live catalogs.** `<PortolanProvider refresh={600000}>` (or `{ interval, onFocus }`, also on every template)
re-reads the catalog every ten minutes and when the page regains focus, keeping the view, layers and time.

**Headless core.** `@earthal-labs/regolith-ui/core` has the catalog loader, render-path choice, style preparation,
legend builder, filter builder and evaluator, geodesy and time helpers as plain TypeScript, with no React or map. It runs in Node, workers and tests.

**Sign-in and access.** The library works with any auth provider through a small `AuthAdapter`
(status, user with roles, sign in/out, optional `getToken`). Wrap your app in `<AuthProvider adapter={...}>`, then use
`UserMenu`, `SignedIn`, `SignedOut`, `<Can role="editor">`, and `AccessBadge`. `useAuthFetch()` sends the session with
catalog requests: same-origin cookies, and a bearer token (if the adapter has one) only to the app's own origin and any
`tokenOrigins` you list, so a public catalog on another domain keeps working when someone is signed in. A collection opts in to restriction with a
`regolith:access` field ([conventions](docs/catalog-conventions.md#regolithaccess)); users who can't open it never see it.

For Clerk, `@earthal-labs/regolith-ui/clerk` has `useClerkAdapter()` (needs `@clerk/react` 6+). Roles come from the
user's Clerk organization role plus a `roles` array in their public metadata; pass `roles` to change that.

For any OpenID Connect provider (Cognito, Keycloak, Auth0, Entra ID, Okta, Clerk), `@earthal-labs/regolith-ui/oidc` has
`useOidcAdapter({ issuer, clientId, roleClaim? })`: authorization code with PKCE in the browser, no client secret and no
dependencies. Tokens stay in the tab's sessionStorage. `roleClaim` (dotted for nested claims, e.g. `realm_access.roles`)
turns a claim into roles.

**Portal: members, roles, groups and sharing.** Wrap the app in `<PortalProvider adapter={...}>`
and use `GroupsBrowser`, `GroupCard`, `GroupFormDialog`, `GroupMembers`, `MembersTable`, `InviteDialog`, `BulkInviteDialog` (invite
from a CSV file), `RoleSelect` and `ShareDialog`, and `<Can privilege="members:manage">`. Roles are lists of privileges (Viewer, Contributor,
Publisher, Administrator built in). The backend is a `PortalAdapter`: `createHttpPortal({ baseUrl })` speaks the REST
routes in [docs/portal-api.md](docs/portal-api.md), which also lists the rules a backend must keep (nothing restricted
leaks, not even its name). `createPortalEngine` (in `/core`) is those rules as a headless function a server runs over one JSON state, with
`claimMembership` for sign-in; `createMemoryPortal(seed)` runs the same engine in memory for demos and tests. `Stepper` and
`FileDrop` build multistep forms such as an Add Data wizard. Pages: `FeaturedContent` (the home page's featured
datasets and groups) and `FeaturedEditor`, `MyContent` with `BulkShareDialog`, and `GroupPage`. Give `CatalogPortalApp`
a `portal` and it has them all: featured rows on the catalog, Groups, My content and Organization pages, and Share on
item pages, each shown only to roles that can use it. Backends that serve the optional routes (`createHttpPortal({ features })`)
add Organization tabs for Roles (custom roles), Access (who can join, default sharing and licence), Status (usage and a
catalog check) and Activity, and on item pages a History tab with Restore, a More menu with Upload new version
(`updateHref`) and Delete, and saved styles; `SiteFooter` shows the footer links set on Organization > Site. Organization > Site > Banner turns on
an organization-wide banner (maintenance, an outage, news), which `SiteBar` shows under itself on every page, inside
an optional time window; people may close it when the administrator allows, and it comes back when its words change.

**One top bar on every page.** Give `CatalogPortalApp` a `mapHref` and `CatalogExplorerApp` a `portalHref` (plus the
same `auth`, `portal` and `home`), and both show the same bar: the site's name (it leads Home), one tab, Datasets, plus
any `links` you pass, and the signed-in person's menu with Notifications (when you pass `notificationsHref`), My content,
Groups, Organization and Account, each only for people who can use it. Maps open from their item pages, so the map has
no tab. Wrap a page of your own (an Add Data wizard) in `SitePage` for the identical bar, or build it with `useSiteNav`.
With `home`, the portal opens on a one-screen Home page that administrators design on Organization > Site. Organization > Site sets the site's name (the bar and the browser tab), logo, tab icon and accent colour for
every page with a site bar. With `addHref`, an "Add data" button sits
on the Datasets page for roles that may add content; it is never a tab.

**Web maps.** A web map is a saved arrangement of catalog layers: which ones, in what order, their names, opacity and
symbology, the view and the basemap, as a small JSON document that points at collections by id. A catalog can publish
maps (`"regolith:webmaps"` on its root catalog.json); an app saves them through a `WebMapAdapter` (`createHttpWebMaps`
for the REST routes in [docs/webmap-api.md](docs/webmap-api.md), `createMemoryWebMaps` for demos). Pass `webMaps` to a
template and maps are listed beside the datasets as items of kind "Map" (cards, search, featured rows, My content).
`CatalogExplorerApp` with `webMaps` becomes a map viewer: it opens `?webmap=<id>` (or a new, blank map), adds layers with
the Layers panel's "Add data" (search the catalog, or paste a STAC URL from elsewhere), and saves with `WebMapControls` (Save, Save a copy, Map details, New map) in its header. `CatalogPortalApp`
shows a map's item page (`WebMapItem`) and opens it in the viewer through `mapViewerHref`. Headless: `parseWebMap`,
`checkWebMap`, `catalogWebMaps`, and in `/core` the engine's `canSeeItem`/`canEditItem` for a server that serves maps.

These components only decide what to show. **They do not protect data**: files in a public bucket stay public to
anyone with the URL. Keep restricted data private and have the server that serves it check the user (for example,
CloudFront signed cookies issued after sign-in). The Regolith deploy is where that enforcement lives.

**Theming.** Classes are prefixed `rgl-`, and every component takes `className`. All colours, shadows, text sizes,
the radius and spacing are `--rgl-*` custom properties: override them on `:root` or any wrapper to match your site.
The main ones:

| Token                                                     | Default                         | Used for                                     |
| --------------------------------------------------------- | ------------------------------- | -------------------------------------------- |
| `--rgl-font`                                              | system UI stack                 | all text                                     |
| `--rgl-text`, `--rgl-muted`                               | `#1c2430`, `#5a6573`            | body and secondary text                      |
| `--rgl-bg`, `--rgl-surface`, `--rgl-border`               | `#fff`, `#f5f7fa`, `#d5dbe3`    | panels, quiet fills, lines                   |
| `--rgl-accent`, `--rgl-accent-hover`, `--rgl-accent-soft` | `#1d5fb8`, `#174d96`, `#e8eff8` | links, primary buttons, the active-item fill |
| `--rgl-font-xs` … `--rgl-font-lg`                         | `0.75rem` … `1.05rem`           | the type scale                               |
| `--rgl-radius`, `--rgl-gap`                               | `6px`, `0.75rem`                | corners and spacing                          |

The rest (notice colours, switch track, tooltip, shadows) are at the top of `src/styles.css`.

**Bundle size.** The GeoParquet reader and the COG decoder load on first use, so an app that only shows PMTiles
doesn't download them.

**Private catalogs.** Pass `fetch` (for catalog JSON) and `transformRequest` (for MapLibre tile requests) to
`PortolanProvider`, or to any template, to sign URLs or add tokens.

### Limits in v0

- **COGs must be Web Mercator (EPSG:3857)** to draw: the browser COG plugin doesn't reproject. Portolan's multi-scene
  collections publish a 3857 `overview` as their `visual` asset, so those draw. Other COGs are listed with downloads,
  and the browser says why they can't be drawn.
- **Raster colour ramps.** A single-band data COG is coloured from its band `statistics` (or `render:rescale`), `nodata`
  and `render:colormap_name` (viridis by default; matplotlib names, `_r` reverses), with one range across a time series,
  and the legend shows the ramp. Visual, classified and multi-band COGs draw in their own colours. Without a range a
  single-band COG still draws black.
- **GeoParquet is read whole** in the browser, which suits files of a few MB. Large vector data should ship PMTiles.
- **Joined tables are read once per page** (their named columns, every row) and grouped by time; a table of a few
  hundred thousand rows is fine, tens of millions is not. One table per collection; per-item tables aren't supported yet.
- **Whole-period summaries** come from items (a summary item per day); a joined table has no summary view yet.
- `PlaceSearch` sends what people type to the geocoder; Photon's public server is for fair use, so self-host it or pass
  your own `Geocoder` for heavy traffic.
- `AttributeTable`, `Chart`, `SummaryStats` and `FeatureSearch` read the GeoParquet file whole (default limit 25 MB); larger files show a download prompt.
- `Measure` is pointer-driven; there is no keyboard way to place points yet.
- The `basemap` prop is read once; switch basemaps at run time with `BasemapGallery` or `setBasemap`. Style `glyphs` and `sprite` come from the basemap, so a
  catalog style with text labels needs a basemap that has glyphs.

## Outside services, privacy and security

The components send nothing to Earthal Labs and include no analytics. Out of the box, two kinds of request leave the
page for a third-party service, and each one sees the visitor's IP address:

| Service                                              | Used by                                      | What it sees                     | To change it                                                                   |
| ---------------------------------------------------- | -------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------ |
| [OpenFreeMap](https://openfreemap.org) basemap tiles | `Map`, `BasemapGallery`, the templates       | The area of the map being viewed | `basemap` on `Map`, `options` on `BasemapGallery`, `basemaps` on the templates |
| [Photon](https://photon.komoot.io) place search      | `PlaceSearch` only (no template includes it) | What people type                 | `geocoder` on `PlaceSearch` (self-host Photon or write a `Geocoder`)           |

Everything else a page loads comes from the catalog: its JSON and data files, wherever the catalog's links point.

What the components keep in the browser: sign-in tokens from `createOidcAuth` in the tab's session storage (never
localStorage or a cookie), and in localStorage a cache of drawn thumbnails (about 1.5 MB at most), the portal's name, icon
and home page title, which site banner a person closed, and `Bookmarks` views when that tool is given a `storageKey`.

Security notes for apps built on the library:

- **Catalog text is untrusted.** Titles, descriptions and properties render as text, and links only through `safeHref`,
  which drops schemes other than web, mail and cloud storage addresses.
- **Auth components only decide what to show.** They never protect data; the server that serves the catalog must
  enforce access.
- Under a Content-Security-Policy, the COG decoder needs `'wasm-unsafe-eval'` in `script-src` and `blob:` in
  `worker-src`.

Report a vulnerability privately: see [SECURITY.md](SECURITY.md).

## Develop

| Command                  | What it does                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `pnpm install`           | Install dependencies (also builds `dist/` through `prepare`)                                 |
| `pnpm dev`               | Storybook at http://localhost:6006, against the public reference catalog                     |
| `pnpm check`             | Typecheck, lint, format check, unit tests, library build and size budget: what CI runs       |
| `pnpm size`              | Build small apps against `dist/` and fail if one outgrows its gzipped budget (below)         |
| `pnpm format`            | Format everything with Prettier                                                              |
| `pnpm check:git-install` | Install the current commit from git as a consumer would, with the store under `node_modules` |
| `pnpm build-storybook`   | Build the docs site into `storybook-static/`                                                 |
| `pnpm build-gallery`     | Build the public gallery: Storybook plus a demo catalog beside it (below)                    |
| `pnpm smoke`             | Every story at desktop and mobile widths: no errors, axe WCAG 2.2 AA, screenshots            |
| `pnpm layout`            | Every story at 320, 390, 768 and 1280 px: sideways scroll, stray scrollbars, layout shift    |
| `pnpm time-catalog`      | Build a synthetic dated catalog for the time stories (below)                                 |

Unit tests run against the reference catalog's JSON in `test/fixtures`. To try everything in a real browser without
network access to the public catalog, serve a local copy (with its data files) and point Storybook at it. `pnpm smoke`
needs Playwright with Chromium.

```bash
node scripts/serve-static.mjs path/to/portolan-reference 8787 &
STORYBOOK_CATALOG_URL=http://localhost:8787/catalog.json pnpm build-storybook
node scripts/serve-static.mjs storybook-static 6006 &
pnpm smoke
pnpm layout           # LAYOUT_ONLY=portal,templates for some stories, LAYOUT_SHOTS=1 for screenshots
```

The public gallery at https://earthal-labs.github.io/regolith-ui/ is built from `main` by the Gallery workflow (and weekly,
so the made-up weather stays current). `pnpm build-gallery path/to/portolan-reference` builds the same thing locally: it
copies the reference catalog and a demo weather catalog into `storybook-static/demo/`, so every story works offline.

`pnpm layout` fails a story when, at any of the four sizes, the page scrolls sideways or an element pokes off screen, a
full-screen app scrolls as a page, a box scrolls inside a scrolling page, content moves after first paint (cumulative
layout shift above 0.05), a phone control is smaller than 24 px, or text is cut off without an ellipsis. Run it on any
layout change, with `pnpm align` for alignment.

The "Time and places" stories need a dated catalog. Build a synthetic one (an animated grid always; with a copy of the
reference catalog, also a joined county forecast and an hourly PMTiles loop), serve it, and start Storybook on it:

```bash
pnpm time-catalog /tmp/time-catalog path/to/portolan-reference
node scripts/serve-static.mjs /tmp/time-catalog 8788 &
STORYBOOK_TS_CATALOG_URL=http://localhost:8788/catalog.json pnpm dev
```

The source tree is `src/catalog` (headless: loading, render paths, styles, time, joins), `src/context` (the shared
state), `src/components` (map and layers), `src/tools`, `src/data`, `src/places`, `src/layout` and `src/ui` (the widget groups in
"What's in it"), `src/auth` and `src/templates`. Public exports are listed in `src/index.ts` and `src/core.ts`.

### Bundle size

Apps pay only for what they import: the build is plain ES modules with `sideEffects` limited to the stylesheet, so a
bundler drops every unused component. `pnpm size` measures the library's own code (minified, gzipped; React, MapLibre and
the data readers not counted) in four small apps and holds each to a budget:

| App                              | Size at v0.53.0 |
| -------------------------------- | --------------- |
| One `Button`                     | 1 kB            |
| `Map`, `CatalogLayers`, `Legend` | 61 kB           |
| `CatalogExplorerApp`             | 112 kB          |
| `/core` `loadCatalog`            | 2 kB            |

The GeoTIFF decoder runs in a worker that loads only when a COG is drawn.

## Releasing

A release is a pull request that bumps `version` in `package.json` (and the tag in the install example above) and adds a
`## [X.Y.Z] - YYYY-MM-DD` section to [CHANGELOG.md](CHANGELOG.md). `pnpm check` fails if the version has no section.

Once it merges and CI passes on `main`, the Release workflow tags that commit `vX.Y.Z` and publishes a GitHub release
with the changelog section as its notes. Nobody tags by hand. Consumers pin the tag. With the repository variable
`NPM_PUBLISH=true`, the same workflow also publishes the version to npm, with provenance.

Setting up npm (once):

1. Create the `earthal-labs` organization on npmjs.com (free for public packages).
2. Make a granular access token that can publish to it, and save it as the repository secret `NPM_TOKEN`.
3. Set the repository variable `NPM_PUBLISH` to `true`.
4. In Actions, run **Release** by hand with the latest tag (for example `v0.54.0`): that is the first publish.
5. On the package's npm settings, add a trusted publisher: GitHub Actions, `earthal-labs/regolith-ui`, workflow
   `release.yml`. Then delete the `NPM_TOKEN` secret and the token: later releases sign in with the workflow's own identity.

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
