# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [0.2.1] - 2026-12-08

Requests from the Regolith deploy sample and the weather app.

### Fixed

- A collection whose COGs are only on its items (what Portolan CLI writes) can now be switched on: it draws its single
  item, or steps through its dated items. ([#18](https://github.com/earthal-labs/regolith-ui/issues/18))
- Single-band data COGs no longer draw black: they are coloured from `bands[].statistics` (or `render:rescale`),
  `nodata` and `render:colormap_name`, with one range across a time series, and `Legend` shows the ramp. Multi-band and
  visual COGs are unchanged. New core helpers `rasterRamp`, `itemsRamp`, `rampLegend` and `colorCog`.
  ([#19](https://github.com/earthal-labs/regolith-ui/issues/19))
- A table collection whose only drawable part is its `regolith:join` can be switched on in `CatalogBrowser`: `renderPath`
  returns `join` when the joined collection has PMTiles (pass `getCollection` to check it).
  ([#20](https://github.com/earthal-labs/regolith-ui/issues/20))
- `Legend` titles a column-coloured section with the column's short description and unit; `DownloadPanel`, `DataUrls`
  and `ItemDetails` call a geometry-free table "Parquet", not "GeoParquet". ([#21](https://github.com/earthal-labs/regolith-ui/issues/21))

## [0.2.0] - 2026-12-08

Requests from the local-energy-forecasts app, all generic to any Portolan catalog.

### Added

- Time series: `CollectionLayer` draws a collection with dated items one step at a time through the new
  `TimeSeriesLayer`, which loads the next steps in the background, keeps the current step until the next one has
  loaded, and cross-fades (a plain swap with reduced motion). ([#11](https://github.com/earthal-labs/regolith-ui/issues/11))
- `CatalogTimeSlider`, shown by `CatalogExplorerApp` when a visible collection is a time series, starting at the latest
  date; `TimeSlider` gains `start`. ([#13](https://github.com/earthal-labs/regolith-ui/issues/13))
- Table joins: colour a PMTiles layer from a Parquet table joined on a key with feature state, following the shared
  time, declared in the catalog (`regolith:join`) or passed as `join`. Legend shows the ramp and "No data";
  FeatureInfo shows joined values first. ([#9](https://github.com/earthal-labs/regolith-ui/issues/9))
- `PeriodTimeSlider`: days (or months, years) then the steps inside, with an "All day" summary view that shows the
  period's summary item. ([#14](https://github.com/earthal-labs/regolith-ui/issues/14))
- `FeatureTimeline`, also inside FeatureInfo: a feature's values over time as an accessible chart; choosing a time sets
  it. ([#15](https://github.com/earthal-labs/regolith-ui/issues/15))
- `HoverInfo`, on by default in `CatalogExplorerApp`: name and value next to the mouse. ([#16](https://github.com/earthal-labs/regolith-ui/issues/16))
- `PlaceSearch` with a provider-neutral `Geocoder` and a Photon adapter, and a shared `Combobox` (FeatureSearch now
  uses it). ([#10](https://github.com/earthal-labs/regolith-ui/issues/10))
- Catalog refresh: `refresh` on `PortolanProvider` and every template, `refreshCatalog()`, and `CatalogUpdateNotice`.
  ([#12](https://github.com/earthal-labs/regolith-ui/issues/12))
- `unit` on `table:columns` entries is shown with values.

### Fixed

- `Shell` without a header no longer squashes the map into the first grid row.

## [0.1.2] - 2026-12-08

### Fixed

- Installing from git no longer fails when pnpm's store sits inside a
  `node_modules` folder (the GitHub Actions default with `pnpm/action-setup`).
  `FieldsTable`, `CatalogExplorerApp`, `DashboardApp` and `DataViewerApp` now
  declare their return types, so their type declarations don't point into the
  store. ([#7](https://github.com/earthal-labs/regolith-ui/issues/7))

### Changed

- Repository conventions shared with `earthal-labs/regolith`: Prettier (`pnpm format`, checked by
  `pnpm check`), `.nvmrc`, `.editorconfig`, `.gitattributes`, a CLAUDE.md, and a README that
  installs from a git tag. No runtime changes beyond the fix above.

### Added

- `pnpm check:git-install`, also run in CI: installs the current commit from
  git with the store inside `node_modules` and checks that `dist/` is built.

## [0.1.1] - 2026-12-08

### Fixed

- Installing from git (for example
  `git+https://github.com/earthal-labs/regolith-ui.git#v0.1.1`) now works. A
  `prepare` script runs `pnpm build`, so `dist/` is built on install. With
  pnpm 10, list `@earthal-labs/regolith-ui` in `pnpm.onlyBuiltDependencies` so
  the script is allowed to run. ([#4](https://github.com/earthal-labs/regolith-ui/issues/4))
- A thumbnail that fails to load (404 or blocked) now shows the usual
  placeholder instead of a broken image, in `CatalogBrowser`,
  `CollectionGallery`, `CollectionInfo`, `ItemDetails` and the `UserMenu`
  avatar. ([#6](https://github.com/earthal-labs/regolith-ui/issues/6))

### Added

- `Thumbnail`: an image with a fallback for a missing or failed URL.

## [0.1.0] - 2026-12-08

First release, not published to npm.

- Catalog-driven map components for Portolan: `Map`, `CatalogProvider`,
  `CatalogBrowser`, `CollectionGallery`, PMTiles, COG and GeoParquet layers,
  `Legend`, `TimeSlider`, feature info, attribute table, search, filter,
  charts, summary stats, downloads, measure, bookmarks, export and share.
- Item pages (`ItemDetails`) with fields, files and `DataUrls` for adding the
  data to QGIS or ArcGIS.
- App templates: Explorer, Data viewer, Time viewer, Dashboard and Catalog
  portal.
- Provider-neutral sign-in (`AuthProvider`, `SignedIn`, `SignedOut`, `Can`,
  `UserMenu`, `AccessBadge`, `useAuthFetch`) and a Clerk adapter in the
  `./clerk` entry.
