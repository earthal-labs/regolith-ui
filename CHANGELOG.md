# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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
