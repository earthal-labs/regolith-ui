# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.86.0] - 2026-12-21

The table searches and sorts files too large to read whole.

### Added

- **`AttributeTable` searches and sorts a file over its read-whole limit** (25 MB by default), with the same search
  box and column headers as a small one and the same answers: text anywhere in a row, numbers by size, text by the
  alphabet, blanks last, ties in the file's order. Until now such a file only paged in file order. Nothing new is
  installed and no server is involved: the table reads the file in parts over ranged requests.
  - A search reads only the columns that could hold the text (a word skips number, date and yes/no columns), never
    the geometry, and keeps the rows it found. A sort reads its one column. The page then reads the parts of the file
    that hold its rows, and the next pages with them.
  - While a read takes more than a moment, the table shows how far it has got and a Cancel button, and stays where
    it is. Cancel stops the requests and puts the table back as it was.
  - `maxQueryBytes` (default 100 MB) is the most one search or sort may read. Past it the table says "Too large to
    search" or "Too large to sort" before fetching anything, and stays as it is. `maxBytes` is unchanged: it still
    decides when a file is read whole and how much a page in file order may fetch.
- `ParquetPager` gains `search(text, columns)`, `rank(column)` and `readRows(rows)`, each with `maxBytes`, `signal` and
  `onProgress`; `ParquetTooLargeError` is what they throw past the limit. `orderRows(numRows, matches, sort)` turns a
  search's rows and a column's ranks into the order to show.

### Fixed

- A page number past 999 is written as its name says it ("48,000"), so speech input finds the button.

### Updating

- A table of a large file now has a search box and sortable headers. It still doesn't follow the map's filters or
  "only rows in the map view"; those need the file read whole.
- The note on a large table reads "Large file: read in parts."

## [0.85.0] - 2026-12-21

A raster the map can't draw says why: on the dataset page, on the map and in the catalog check.

### Added

- **A raster whose projection the catalog doesn't list is checked before it is drawn.** Such a COG was taken for Web
  Mercator, and when it wasn't, the map stayed blank without a word. The library now reads the start of the file (one
  small range request) and, when the file's own header names another projection, leaves the raster off the map and
  says "The catalog doesn't list this raster's projection, so it can't be drawn on the map." A file in Web Mercator, a
  file that records no projection and a file the browser can't read that way all draw as before.
- **The dataset page says it** where the View button would be. A raster with a `proj:code` the library has no
  definition for gets its own sentence there ("This raster is in EPSG:2263, a projection the map doesn't know.");
  until now the button was missing with no reason given.
- **`MapProblems`**: a notice over the map for each layer that is on but not drawn, with the layer's reason and a
  Dismiss button. Every map template has it; an app with its own `<Map>` adds `<MapProblems />` beside its layers.
  The legend panel lists such a layer with its reason, where it used to say "No layers on"; the legend card over the
  map (`MapLegend`) leaves it to the notice, so it is said once (`showProblems` changes either).
- **The catalog check warns about both cases** and names the file: `regolith-check-catalog` (`checkCatalog`) opens up
  to 20 rasters that list no projection (`maxRasters`) and counts the rest. They are warnings, so a catalog still
  passes. The catalog grade notes how many rasters list no projection, under machine-readable metadata.
- `listsProjection(asset)` in `/core`: whether a catalog asset lists a projection.
- The header reader is a piece of its own that loads the first time a raster with no listed projection is shown or
  checked, so a catalog that lists its projections never downloads it.
- The fix, with examples, is in [docs/projections.md](docs/projections.md) under "When a raster can't be drawn".

### Changed

- Messages about a raster's projection state what is wrong in one sentence, in all nine languages. The how-to that
  "a projection the map doesn't know" carried has moved to the docs.

### Fixed

- The share dialog keeps a choice made in the instant its form appears. The form copied the item's sharing a moment
  after showing it, which could undo a click that landed in between.

### Updating

- A dataset whose raster lists no projection and isn't in Web Mercator loses its View button and shows the note
  instead; its map showed nothing before. To draw it, add `proj:code` to the asset
  ([docs/projections.md](docs/projections.md)).
- A catalog with rasters that list no projection gets one more note in its grade, which takes machine-readable
  metadata from A to B when nothing else was noted there.

## [0.84.0] - 2026-12-20

Maps open on the catalog's own data instead of North America.

### Changed

- **A map with nowhere to open on opens on the area of the catalog's data**: the box around its datasets' extents,
  counting only the datasets the visitor may open. Until now it opened on North America. Everything that already said
  where a map opens still wins, in the same order: a map's own `bounds`, `center` or `zoom`, a link's view, a saved
  map's view, the site's area (Organization > Site > Maps, or `site.map.bbox`), the `view` prop and the catalog's
  `"regolith:viewer".view`. "Opens on: All the data" on Organization > Site now means what it says.
- A dataset that reaches halfway round the world or more (a world layer, or national boundaries with islands on both
  sides of the antimeridian) only counts when no dataset is smaller. It is in view wherever a map opens, and would
  otherwise pull every catalog that holds one out to the whole world.
- The fit comes no closer than zoom 14, so a catalog of one point opens on its surroundings.
- A catalog with no dataset that says where it is opens on the built-in view, as before. A map that opened before
  its catalog was read moves to the data once, without animation, unless a link or a person has moved it by then.

### Added

- `catalogStartView(catalog)`: where maps open on a catalog that doesn't say, worked out as above. `unionBBox(boxes)`:
  the box around several boxes. A `ResolvedStartView` box can carry `maxZoom`, the closest its fit may come.

### Updating

- A site that never said where its maps open now opens them on its data. To open somewhere else, choose a dataset
  under Organization > Site > Maps > Opens on, or set `view` (or `"regolith:viewer".view`, or `site.map.bbox`).

## [0.83.1] - 2026-12-20

### Fixed

- A site with a logo no longer shows the Home icon first on a phone. On a first visit the site bar drew the icon
  while the portal's settings were on their way, then swapped it for the logo. The icon now waits for the answer, with
  a quiet placeholder in its place; a later visit shows the logo at once, as before.

## [0.83.0] - 2026-12-20

One view-only map for a saved web map and for a dataset on its own. A web map is its author's: people open it to look
at, with the layers, styles, view and tools the author chose, and go to the Map workspace to change it or to explore a
copy.

### Changed

- **A saved web map opens view-only.** `CatalogExplorerApp` with `?webmap=<id>` (or the `webMap` prop) shows the map as
  its author left it: its layers, names, styles, basemap and view, the tools the map lists (`tools`; the legend first
  when it lists none), and Share. Layers can be switched off, seen through and zoomed to; there is no Add data, rename,
  restyle, remove or Save, switching a layer is never an "unsaved change", and leaving never asks. Until now the map
  opened in the workspace for everyone, with every editing tool but Save.
- **Edit and Open in Map lead to the workspace.** A view-only map ends its tool bar with Edit, for people who may save
  the map, or Open in Map, for everyone else, who get a copy to explore. Both go to `?webmap=<id>&edit=1` (the new
  `edit` prop does the same). A new map, and a map just saved from the workspace, are in the workspace as before.
- In the workspace every tool is offered. A map's `tools` list is what its author chose for the people who look at it,
  and no longer trims the workspace the map is made in.
- **The portal's own map page is the same view-only map**, for a web map (without `mapViewerHref`) and for a dataset's
  "View". It had no tools: layers, a legend and the time slider. It now has the legend, layers, basemap, bookmarks,
  filter, measure, details, downloads and Share (or the tools the catalog's `"regolith:viewer".tools` lists), the
  site's tabs in its bar, and, with `mapHref`, **Open in Map**: the site's map page with that dataset switched on, at
  the view the visitor had.
- A web map without a saved view fits its layers at once when it opens, instead of flying there.

### Added

- `WebMapSessionProvider` takes `viewOnly`, and `map`: a web map document to open as given, for a map that isn't saved
  anywhere. `useWebMapSession().viewOnly` says which mode the map is in.
- `LayerList` takes `rename={false}` and `reorder={false}`, for a list people only look through.
- An `ActionBar` item can be a link (`href`) instead of a button.
- `SharePanel` takes `linkUrl` and `ShareButton` takes `url`: the address to copy, when it isn't the page's own. The
  workspace uses it so a copied link always opens the map view-only.
- `WebMapSavePanel` takes `viewHref` and offers "View map", the saved map as the people it is shared with see it.
- `webMapPageUrl(id, edit)` writes the workspace address with `edit`.
- `zoomToBBox` takes `animate: false`.

### Fixed

- A web map opened on the portal's own map page ignored its saved view: the page's address (`#map=<id>`) was read as a
  link's view. Only `#map=zoom/lat/lng` is one.

### Updating

- A link to a saved map (`?webmap=<id>`) now opens it view-only. Nothing needs changing; add `&edit=1` only where a
  link should open the workspace.
- An app that passes `webMap` and expects the workspace passes `edit` too.

## [0.82.0] - 2026-12-20

### Added

- The compact header (the templates about one dataset, the story map, and a map that stands alone) has the language
  menu, opens in the site's language, and shows the site's banner under it, as the site bar does. Until now only pages
  with the site bar had them. `"languageMenu": false` in the site's settings hides the menu here too.
- `Skeleton` takes `inline`: a placeholder that sits in a line of text and keeps that line's height, for one value on
  its way beside a label that is already known.
- `Map`: `bounds` that are only known after the map opened (a dataset's extent, once the catalog has loaded) are
  fitted once, without animation, unless the map has been moved by then.

### Changed

- While their data loads, `SummaryStats` shows its cards with their labels and a placeholder for each number, and
  `Chart` its title and a row for each bar it can hold, instead of a few grey lines: what sits under them no longer
  moves when the numbers land. A dashboard's charts and legend jumped down their panel as each part arrived.
- An item page waits for a hand-written README in the Overview's place, instead of showing the catalog's short
  description first and swapping the long text in over it.
- `Legend` shows a loading placeholder while a layer is switched on but not drawn yet, instead of "No layers on".
- Organization > Catalog keeps its usage tiles while the figures are read, a placeholder in each, and holds the place
  of "Checked ..." beside Health: on a phone the strip is three rows tall, and Health jumped down when it filled.
- `Expandable` with `fill` keeps the View more button's room while the text is short, so what follows it stays where
  it is when longer text arrives, and from one item to the next.

### Fixed

- `DataViewerApp`, `TimeViewerApp` and `DashboardApp` open their map on their dataset, as their documentation said.
  They opened on North America unless the app passed `bounds`: a table of the world's cities listed only the rows in
  that view.
- `StoryMapApp` wrote "1 of 3" and "Next: ..." in English in every language.
- A banner in a template's `site` prop is on unless it says `enabled: false`, as one in the catalog is. It was never
  shown without `enabled: true`.
- Charts, figures and search no longer say there is no table, or switch themselves off, during the moment before the
  catalog has loaded.
- The site bar's tabs and subtitle wait for the site's name instead of sliding along when a name longer or shorter
  than its placeholder arrives.
- A link in a Markdown list (a README's list of files) is a full line tall, so a finger has 24 px to land on. It was
  as tall as its letters.

## [0.81.0] - 2026-12-20

### Added

- A start view, so maps no longer open on North America unless nothing says otherwise: `"regolith:viewer".view` on
  the root catalog, or the templates' and `PortolanProvider`'s `view` prop, as `{ bookmark }` (one of the catalog's
  bookmarks, by name), `{ bbox }` or `{ center, zoom }`. Every map in the app reads it. A map's own `bounds`,
  `center` or `zoom`, a link's view and a saved map's view still win. `resolveStartView` and the `StartView` type
  are exported.
- `SharePanel`: copy a link to this view, download the map as an image, and embed code, as one panel.
- [docs/static-sites.md](docs/static-sites.md) has a recipe for a map page of its own, and the starter keeps what
  every page needs (the stylesheet, MapLibre's worker) in `src/setup.ts`.

### Changed

- The Map tab is back: a site with a map page (`mapHref`) has a Map tab after Catalog, on the portal, the map page
  and pages of your own (`SitePage`, `useSiteNav`). It had been gone since v0.22.0. The map page (`CatalogExplorerApp`
  with `portalHref`) now carries the same tabs as the portal, with Map marked; beside a saved map the tab leads to a
  new map and isn't marked. `mapTab={false}` leaves the tab out, as before. If you added the map page to `links` to
  get a tab, either keep that and set `mapTab={false}`, or drop it and set `mapHref`.
- In a map viewer, Save is a tool only for people who may save (a map of their own, or a new one). A viewer or a
  visitor no longer sees a Save tool that tells them to sign in or ask an administrator.
- `CatalogExplorerApp`: export, share and embed moved out of the header into a Share tool in the action bar (inside
  More on a phone), beside Downloads and Save. `headerActions` and `"regolith:viewer".header` now decide what that
  tool offers; with nothing to offer it isn't drawn. The header keeps the site's name, the language and the person.
- The site bar on a phone: a mark stands in for the site's name (the logo, or a home icon where the name is the link
  Home), so the name is no longer cut off, and two or more tabs fold into a menu button at the start of the bar
  instead of running off the screen. Screen readers still hear the name.
- The area maps open on (Organization > Site > Maps, or a static site's `site.map.bbox`) now applies to every map in
  the app, not only the explorer template, and without a visible jump when it is known before the map opens.

### Fixed

- A panel's title lines up with its close button: in the phone sheets (More, Basemap, Data) the title sat 6 px higher.

## [0.80.1] - 2026-12-18

### Fixed

- In a right-to-left page, a text field for a web or email address (`inputMode` or `type` `url` / `email`) keeps the
  address left to right: a `https://` placeholder read `//:https`.

## [0.80.0] - 2026-12-18

### Added

- Text an app hands the portal template can be one per language, as a site bar tab's label already could: a tab added
  to the Organization page (`OrganizationSection.label`) and what Home says until an administrator writes their own
  (`homeDefaults.title` and `tagline`, typed `HomeDefaults`). Each follows the language menu and falls back to the
  base language, then English. `LocalText` is the type for such a text.

## [0.79.0] - 2026-12-18

### Added

- The interface in five more languages: Portuguese (`pt`, Brazilian spelling), Simplified Chinese (`zh`), Japanese
  (`ja`), Arabic (`ar`) and Hindi (`hi`), every string translated, each loaded on first use. Regional tags fall back
  to them (`pt-PT`, `zh-TW`). [docs/translations.md](docs/translations.md) lists all nine.
- Right-to-left layout for Arabic: panels, menus, tables, switches, tab arrow keys and the arrows that mean back and
  next mirror. Time sliders, the compare divider, colour ramps, histograms, coordinates and the map's scale bar and
  credits stay left to right, as on a printed chart. The class `rgl-mirror` flips a direction icon of your own.
- 29 messages that were still written in English are in the message table: a layer that can't be read, the banner
  summary, the invite file check, the web map checks and the legend's "and N more". `checkWebMap` and `planInvites`
  take a translate function.
- Tests fail on a pack left in the wrong script, an Arabic plural without all its forms, French without its
  spacing, and a stylesheet that names a physical side. `LAYOUT_LANGUAGE=ar pnpm layout` runs the layout check in a
  language.

### Changed

- German, French and Spanish were read again against the English: about 60 strings reworded, and French has its
  no-break spaces before `: ; ? !` and inside « ».
- A page in another language no longer flashes English while its pack loads: the first paint waits for the pack
  (three seconds at most), and a change of language keeps the old one on screen until the new one arrives.
- Dates, times and numbers follow the interface language instead of the browser's (item details and history,
  statistics, forecasts, account, file links, activity). Outside English, time slider labels use the language's own
  order ("Mi., 9.", "9日(水) 15時").

### Fixed

- The banner section's closed summary showed a message key instead of the banner's tone.
- The home page preview in Organization > Site ignored the interface language's direction.
- The Account page showed a built-in role's English name in every language. An invite file can now name a built-in
  role in the interface language, and the template to download does.
- Markdown: links listed one to a line sat closer together than the 24 px that touch targets need.
- Gallery: the CompareMaps playground started with its divider at the far left.

## [0.78.0] - 2026-12-18

### Added

- A site bar tab's label can be one per language (`SiteLink.label` as `{ en: "About", de: "Über uns" }`); the tab
  follows the language menu. `textIn` picks the text for a language.
- Getting started: keep the dependency's `git+https://` address, since a lockfile that names it by an SSH address fails on
  CI runners without a key.

### Fixed

- With online basemaps off, an organization's style basemap whose tiles, fonts or icons live on other hosts than the
  style drew empty: the guard refused those hosts. The map now reads the listed style first and allows the hosts it
  names, one TileJSON deep (`styleOrigins`). Other outside hosts stay blocked.

## [0.77.0] - 2026-12-18

### Changed

- Organization > Site is grouped into Identity (Brand and organization, Language), Pages (Home page, Banner, Footer
  links, Error pages) and Maps (Defaults and basemaps): ten sections become seven. Brand and the organization's profile are one
  section, featured groups live inside Home page, and map defaults and basemaps are one section. Same settings, same
  stored JSON. `FormSection.group` boxes sections by group under a heading.
- Organization > Status has one health card: the catalog check's findings sit under the rubric area each counts against
  (`findingArea`), instead of a second list below the grade. Check warnings lower that area, not always
  machine-readable metadata.
- The grade counts a declared default look (`regolith:symbology`, a `regolith:join` colour, `regolith:wind`) as a
  default style.

### Added

- "Save drawn thumbnails" on the health card: draws each missing thumbnail the way the cards do and saves it through
  `PortalAdapter.updateItemThumbnail`.

## [0.76.0] - 2026-12-18

### Added

- `ErrorPage`: standard error pages for not found (404), sign in required (401), no access (403) and something went
  wrong (500), each with its status code, Go to Home, and Sign in or Try again where they help. Administrators can
  reword each one on Organization > Site > Error pages (`FeaturedContent.errors`, `ErrorPageKind`, `ErrorPageText`,
  checked by `errorPagesFields`).

### Fixed

- `CatalogPortalApp`: a `#map=` link to a map or dataset that is missing or not shared with the visitor showed an
  empty map; it now shows "Map not found". Missing items and groups show the same not-found page, so a link gives
  nothing away. A members' page (My content, Organization) opened signed out asks to sign in, and one the person's role
  doesn't include says so, instead of silently showing the start page. A catalog that fails to load shows the error
  page on item and map links.

## [0.75.0] - 2026-12-18

### Added

- `AccessTokens` on the Account page: a person's access tokens for scripts and tools that can't sign in, with New token
  (name and 30, 90 or 365 days; the secret shown once) and Revoke. Optional `PortalAdapter.listTokens`, `createToken`,
  `revokeToken` (`AccessToken`, `NewAccessToken`); http feature `tokens`. Activity actions `token.create` and
  `token.revoke`.

## [0.74.0] - 2026-12-18

### Added

- "Links for desktop tools" on an item page whose files are protected (`ItemSharing.protectFiles`): a dialog makes
  signed links to each of the dataset's files, for 1 or 7 days, for tools that can't sign in, and warns that anyone
  with a link can use it until then. Optional `PortalAdapter.fileLinks` (`FileLinks`); http feature `links`
  (`POST /items/:id/links`). Exports `FileLinksDialog` and `signedFileUrl`. The activity action `item.links` (detail:
  the days) reads "made links to Parks's files for 7 days".

## [0.73.0] - 2026-12-18

### Added

- Organization > Activity has "Download CSV": the entries shown (period and search applied) as a CSV file, one row per
  entry with its time, who, the action code and a sentence. Cells a spreadsheet would run as formulas are defused.
  `GET /activity?since=` may now answer past `MAX_ACTIVITY` when the backend keeps an archive.

## [0.72.0] - 2026-12-18

### Added

- `ShareDialog` offers "Protect its files too" when the backend can protect an item's files (`ItemSharing.protectFiles`),
  for any level but public, and says while the files are moving (`filesMoving`). `setSharing` may carry `protectFiles`.
- Web maps share all or nothing: when a backend refuses to share a map wider than its layers (409 with `layers`), the
  share dialog lists those layers and offers "Share the layers too" (`shareLayers: true`), or Cancel to keep the map as
  it was. `PortalError.layers` carries the list; `ItemSharing.filesFailed` says a move of files didn't finish.

## [0.71.0] - 2026-12-18

### Added

- `ItemSharing.filesPublic`: a backend that uses sharing only to decide who finds an item, and leaves its files open
  to anyone with a link, says so, and the share dialog tells the person sharing in plain words.

### Fixed

- The share dialog's Groups heading was English in every language.

## [0.70.0] - 2026-12-18

### Added

- Maps speak the interface language: zoom, compass, sources and the other map buttons in German, French and Spanish
  (they were always English), relabelled in place when the language changes. Basemap place names follow the catalog's
  language where the basemap's tiles carry it (`name:de`, `name:fr` ...), falling back to the basemap's own label.

### Fixed

- Item page on phones: the blue band was cut to the page margins while its content kept the full-width spacing, so the
  text sat against the band's edge, and the picture's frame pushed it past the column. The band now runs edge to edge
  with even padding, and the picture fits a shorter 2:1 frame.
- Tables in descriptions no longer squeeze a column to one letter per line on a phone: words and code stay whole, and a
  table wider than the page scrolls sideways.

## [0.69.1] - 2026-12-18

### Added

- A documentation site at https://earthal-labs.github.io/regolith-ui/, built from `docs/` (search, and `llms.txt` and
  `llms-full.txt` for AI assistants), with the gallery moved to `/gallery/` (old gallery links still open their story)
  and the starter app running live at `/demo/`. Getting started moved from the gallery into `docs/getting-started.md`.
- An agent skill for AI coding assistants: `npx skills add earthal-labs/regolith-ui` (`skills/regolith-ui`).

### Fixed

- A relative catalog URL (the starter's `./catalog/catalog.json`) loaded the root catalog but none of its children:
  links resolved against the page instead of the catalog. `loadCatalog` now makes the URL absolute first.
- The starter's page had the browser's 8 px margin around the full-page template.

## [0.69.0] - 2026-12-18

### Added

- Static sites as a first-class path: a starter app in `starter/` that builds a full data portal (Home, catalog, item
  pages, map) from one Portolan catalog to plain files, with a GitHub Pages workflow. CI builds it and runs it against a
  sample catalog (`pnpm starter:check`, `starter/src/App.test.tsx`). docs/static-sites.md.
- Site settings without a backend: every template takes a `site` prop, and the root catalog may carry
  `"regolith:viewer".site`, with the same JSON a portal keeps on Organization > Site (name, logo, accent, languages,
  Home, featured datasets, footer links, banner, map defaults). The prop wins key by key; a portal's own settings win
  over both (`cleanSiteContent`, `StaticSiteProvider`, `useStaticSite`).

### Changed

- Without a portal, the site banner, footer, Home text, brand and basemap list follow those settings instead of
  showing nothing.

## [0.68.0] - 2026-12-18

### Added

- COGs in other projections draw on the map: warped to Web Mercator in the browser from an overview about a screen
  wide, read over range requests (`WarpedCOGLayer`, `warpCog`, `colorWarped`). Single-band data takes its ramp and the
  Symbology panel, palette files their palette, RGB files their own colours; thumbnails are drawn the same way.
- The projection comes from `proj:projjson`, a built-in definition for `proj:code` (UTM on WGS 84, NAD83 and ETRS89,
  common national and regional grids, longitude/latitude), or `proj:wkt2` (`assetCrs`, `knownCrs`, `crsConverter`;
  docs/projections.md). The projection library loads only when a map needs it.
- GeoParquet geometry in another CRS (the file's `geo` metadata) is projected to longitude and latitude as it is read;
  it used to draw in the wrong place.

### Fixed

- Item assets take `proj:code` (and the other projection fields) from the item's properties, where Portolan writes
  them. Before, a raster item in another projection was taken for Web Mercator and drew nothing.

## [0.67.0] - 2026-12-18

### Added

- A catalog grade on Organization > Catalog (`gradeCatalog` in the core, `CatalogGradeCard`), after the Portolan catalog
  rubric: an overall letter and one for each of the five areas a program can check (machine-readable metadata,
  documentation, thumbnails and styles, names and structure, upkeep), each with what kept it from an A. The validator's
  errors cap it at D, an unchecked catalog at C. Honesty, examples and wording are left to a person, and the card says so.
- Health findings may carry the rule in plain words (`requirement`) and who can fix it (`remediation`), as the Portolan
  validator reports them; the Catalog page shows the rule under each kind of finding.
- `CatalogPanel` is exported.

## [0.66.0] - 2026-12-18

### Added

- Bring your own basemap. One app-wide setting, read by every map and the basemap list: the organization's own
  basemaps, the one maps open on, and whether the public basemaps are offered (`BasemapProvider`, `useBasemaps`,
  docs/basemaps.md). A basemap is a `.pmtiles` file of the standard open basemap schema (five looks, labels in the
  interface language), a MapLibre style, or XYZ/WMTS raster tiles.
- Organization > Site > Basemaps for administrators: add by address or upload a `.pmtiles` file
  (`PortalAdapter.uploadBasemap`; `createHttpPortal` serves it with the `basemaps` feature), preview each one, pick the default under Maps, and switch online basemaps off.
- With online basemaps off, a guard answers every basemap request to another host with an empty response, so no map
  reaches an outside service. Data layers are not affected.
- `"regolith:viewer".basemaps` for sites with no backend; it accepts the Portolan browser's basemap list as is.
- Saved web maps remember their basemap by id (`basemapId`).

### Changed

- `Map` no longer defaults its `basemap` prop: without one it opens on the setting's default.
- `setBasemap(style, id?)` and `basemapId` on the Portolan context.
- The map and explorer size budgets went up by about 1.5 and 3.5 kB for the basemap setting. The PMTiles basemap
  styles are a new dependency, loaded only when such a basemap is shown.

## [0.65.0] - 2026-12-18

### Added

- The administrator's screens in German, French and Spanish too: Organization (members, roles, access, site, banner,
  catalog health, activity), groups, content and sharing, account settings, the Markdown editor and Add Data. Errors
  from adding a catalog by its address are translated as well.
- `roleWords(role, t)`: a role's name and description in the interface language. Built-in roles are translated while
  they keep their English words.
- `accessLabel`, `sharingSummary` and `sendInvitations` take an optional translator as their last argument (English
  when left out).
- The hard-coded text test also catches text that runs into an expression (`Members{count}`) and now covers
  `src/portal` and `src/context`.

### Changed

- `PRIVILEGE_GROUPS` titles and labels and `BRAND_SWATCHES` labels are message keys; show them with `t()`.
- The map and explorer size budgets went up by about 3.5 kB for the admin screens' English text.

### Fixed

- Two notes in the symbology panel ("From this view", "From this time step") were still English in other languages.

## [0.64.0] - 2026-12-18

### Added

- Interface languages. The library's own text comes in English, German, French and Spanish, and any app can add a
  language or change a string with the `messages` prop; anything a language leaves out shows in English.
  `I18nProvider` sets the language for what it holds (the templates set it for you) and loads a pack only when it is
  shown. The site bar's language menu now switches the interface and a translated catalog together, and
  Organization > Site > Language picks which interface languages it offers. Numbers, dates and times follow the
  language. Exports: `I18nProvider`, `useT`, `useI18n`, `INTERFACE_LANGUAGES`, `matchLanguage`, `translate`,
  `english`, `formatMessage`, `englishMessages`, and the `Messages`, `Translate` and `MessageKey` types. How to add a
  language: docs/translations.md. The administrator's screens are still English only.
- Templates take `interfaceLanguages`, `messages` and `languageNames`.
- A test fails on English written straight into a component, and on a pack that misses a string or a placeholder.
- The gallery's toolbar has a Language menu.

### Changed

- `collectionKind`, `legendFromLayers`, `legendFromColor`, `formatValue`, `datasetFacts`, `freshnessLabel` and
  `formatDistance`/`formatArea` take an optional translate function or locale; without one they read as before.
- The size budgets for a map and the explorer template grow by the English interface text (about 7 kB gzipped); a
  page with one Button doesn't load it.
- A collection that can't be drawn carries a `code` (and `values`) on its render path, so its reason can be shown in
  any language.

## [0.63.0] - 2026-12-18

### Added

- Catalogs in more than one language. A catalog published with translated copies (STAC Language extension:
  `language`, and `alternate` links with `hreflang`, as the Portolan spec describes) gets a language menu in the site
  bar. Picking a language reloads the catalog's text in it and remembers the choice; anything not translated keeps
  its own language. `PortolanProvider` and the templates take a `language` prop, and catalog text on cards, the hero
  and item pages carries a `lang` attribute. Site settings gain a Language section: the language the site opens in
  (default: the visitor's browser) and whether the menu shows. Exports: `LanguageMenu`, `CatalogLanguageProvider`,
  `useCatalogLanguage`, `languageName`, `languageOf`, `sameLanguage`.
- `checkCatalog(url)` in the headless core, and a `regolith-check-catalog <url>` command: checks that a server can host
  a catalog for the browser (cross-origin reads, byte ranges, the CORS headers range readers need) against the
  Portolan spec's Data Storage rules, and says what to fix in plain words.

### Changed

- The map no longer reads a GeoParquet file over 25 MB (`MAX_DRAW_BYTES`) whole when a collection has no PMTiles. The
  layer says the file is too large to draw and to publish PMTiles with it, instead of stalling the page. The data
  table still pages through it.

## [0.62.0] - 2026-12-17

Fixes from the first deployment outside our own.

### Added

- `AttributeTable` reads a GeoParquet file too large to read whole a page of rows at a time, over ranged requests:
  only the file's footer and the rows on the page, without geometry. Search, sorting and the map's filters need every
  row, so that mode leaves them out and says so. It falls back to the download notice when the server can't serve byte
  ranges or one page would still fetch more than `maxBytes` (a file written as one huge row group). The reader is
  exported as `openParquetPager`.
- `--rgl-page-width` (theme key `pageWidth`): the width of the centred content column on the site bar, hero, catalog,
  item and portal pages. 80rem by default; `none` runs them the width of the window.

### Fixed

- A long value in a catalog filter (a publisher's full name) ran past the side panel under the cards and hid its count.
  It is now cut with an ellipsis and shown whole on hover. A long tag no longer runs out of the item page's Tags card
  either: chips in a list stay inside it, cut the same way.
- The Fields and Data tabs on an item page stopped at 360 px, leaving blank card below them. On desktop the table now
  fills the card down to the foot of the side column and scrolls inside it.
- Data tables no longer show a WKB geometry column (described as `binary` in the catalog) as a column of dashes.

## [0.61.0] - 2026-12-12

A documentation pass: every prop of every component now says what it does, and the gallery has a reference of the whole
package.

### Added

- **Reference** in the gallery (and `docs/reference.md`): all 207 exported components and hooks in the package's groups,
  each with one line on what it is and a link to the gallery page that shows it. `pnpm reference` rewrites it from
  `src/index.ts` and the doc comments; the tests fail while it is out of date.
- Gallery pages for `FormSections`, `FormActions`, `ErrorBoundary`, `Expandable` and `Thumbnail`, and stories for
  `FilePicker` (an Upload button of your own) and `InputMessage` on its own.
- A test (`src/docs.test.ts`) that fails on an exported component or prop without a doc comment.

### Changed

- About 300 props that had no description now have one, so the gallery's props tables and editors' hover text explain
  them (defaults included).
- Doc comments no longer write tags such as `<Map>` bare, which broke the text on some gallery pages; `CopyButton`'s
  page logged an error for it.

### Fixed

- A primary `CopyButton` kept its blue hover fill under the green tick and text after a click until the pointer moved
  away, which made it hard to read. The copied state now wins over every variant's hover. `pnpm smoke` checks the
  contrast of a copied button with the pointer still on it.

## [0.60.1] - 2026-12-12

### Fixed

- `Card` no longer cuts off chips or other non-text content at the bottom on phones: only a text body is clamped to three
  lines, anything else shows whole (class `rgl-card__content`).

### Changed

- The glass theme sits on a quiet light-grey page with a graphite banner instead of a multicolour wallpaper.

## [0.60.0] - 2026-12-12

Themes that match real design systems. The two example themes from 0.59.0 are replaced by three that follow published
design systems closely, and the tokens grow to cover what those systems differ on beyond colour.

### Added

- `themes/space-agency.css` (`rgl-theme-space-agency`): a national space agency's public web design system. White
  pages and a black hero, square corners, bold tight sans headings, small bold metadata labels, red primary buttons,
  blue links and controls, carbon greys, thin dashed focus rings.
- `themes/glass.css` (`rgl-theme-glass`): a translucent-glass design language. Blurred, bright-rimmed layers for panels,
  menus, dialogs and sheets, large corners, capsule buttons and fields, green switches, sentence-case section labels,
  the platform's system font.
- `themes/federal.css` (`rgl-theme-federal`): the US government's web design system. Serif headings over a sans, its
  cool greys and primary blue, square fields with dark borders, a thick bright focus ring, alerts with a thick status edge.
- Tokens, all optional and defaulting to today's look: `--rgl-primary`, `--rgl-primary-text`, `--rgl-primary-hover`
  (primary buttons apart from links), `--rgl-button-radius`, `--rgl-button-weight`, `--rgl-control-radius`,
  `--rgl-control-border`, `--rgl-control-on`, `--rgl-switch-on`, `--rgl-focus-width`, `--rgl-focus-style`,
  `--rgl-focus-offset`, `--rgl-label-font`, `--rgl-label-case`, `--rgl-label-tracking`, `--rgl-notice-border` and
  `--rgl-notice-edge`, with the matching `RegolithTheme` keys.
- The gallery loads the themes' free fonts (Inter, Public Sans, Merriweather, Source Sans 3) from `@fontsource`
  development packages; an app loads its own.

### Removed

- `themes/mission.css` and `themes/frost.css`, replaced by the themes above.

## [0.59.0] - 2026-12-12

Themes. The components can now take on a very different look from design tokens alone: a dark mission-control theme
and a frosted-glass theme ship as examples, and a theme can be written as a typed object.

### Added

- Ready-made themes: `@earthal-labs/regolith-ui/themes/mission.css` (dark, square corners, uppercase titles) and
  `/themes/frost.css` (translucent, blurred panels over the page or map, round corners). Import one after the
  stylesheet and put `rgl-theme-mission` or `rgl-theme-frost` on any ancestor.
- Tokens: `--rgl-page` (the background behind everything), `--rgl-raised` and `--rgl-raised-blur` (panels, cards,
  menus, dialogs, sheets and map overlays, so they can be glass), `--rgl-heading-font`, `--rgl-heading-case` and
  `--rgl-heading-tracking`, `--rgl-radius-sm`, `--rgl-radius-pill` and `--rgl-danger-text`. Every default looks as before.
- `themeStyle(theme)`, `themeCss(theme, selector)`, `accentTheme(colour)`, `THEME_TOKENS` and the `RegolithTheme`
  type (also in `/core`): a theme as an object the compiler checks, applied as `style` or written as a stylesheet.
- Gallery: a **Theming** section (guide, the themes side by side, a portal and a map viewer in each, and a theme
  builder that prints its code), and a **Theme** menu in the toolbar that shows any story in any theme.
- `SMOKE_THEME=mission pnpm smoke` runs the browser checks with a theme on.

### Fixed

- `PageHeader`, `Accordion`, `Combobox`, `CopyField`, `Dropdown` and `Markdown` placed on their own use the library's
  typeface instead of the browser's serif.
- Dialogs and map popups draw their own background instead of the browser's, so they follow a theme's colours.
- Dataset card badges, the hero search box, the coordinates readout and the catalog's count badge use theme tokens
  instead of fixed white.

## [0.58.1] - 2026-12-12

### Changed

- A phone sheet has one header row: the first `Panel` (or `Tabs`) inside it shows the sheet's close button beside its
  own title, instead of a close button on a row of its own.
- Less text in the tools: no filter column hints, no "Showing every feature", no panel description in the data viewer,
  empty states with a heading only, and shorter notes in symbology, downloads, embed and item pages. The filter's column
  list uses column titles where the catalog has them.

### Fixed

- An open phone sheet or tool panel meets the tab bar under it, with no gap or shadow between them, whatever the bar's
  height.

## [0.58.0] - 2026-12-12

Maps keep the screen on phones. Legends and map cards fold out of the way, and an app's side panels and tables open as
sheets over a full-screen map instead of stacking under a small one, with no extra work from the app.

### Added

- `MapOverlay` takes a `label` (and `icon`, `defaultOpen`): the card then folds to a small button. Phones start folded,
  larger screens open; Escape folds it, and an open card folds when a panel or the feature sheet opens on a phone.
- `MapLegend`: the legend as a foldable card over the map, hidden while no layer is on.
- `Shell` takes `startLabel`, `endLabel` and `bottomLabel` (and icons). On phones a named column or strip opens as a
  sheet from a tab bar under the map, one at a time, instead of stacking under the map.
- `formatValue` in `/core`: one attribute value as text, as the table and the feature details show it.

### Changed

- `DataViewerApp`, `DashboardApp`, `TimeViewerApp`, `CatalogPortalApp`, `EmbedMapApp` and `StoryMapApp` use
  `MapLegend` and named Shell regions: on a phone the map fills the screen and Filter, Data, Summary and Files open as
  sheets. `StoryMapApp` now shows its legend on phones too, folded.
- Gallery examples are built the same way (full-screen map, tools as panels or phone sheets).

### Fixed

- GeoParquet and Parquet tables failed with "footer != PAR1" on hosts that compress files on the fly (GitHub Pages,
  where the public gallery lives): the file is now read whole when ranged reads can't be trusted.
- Tables and feature details no longer print ids, codes and years with thousands separators ("1,074", "2,023"), and show
  decimals exactly instead of abbreviating them ("12.3k").
- On phones, panels stacked under a map in a full-screen `Shell` were cut off and out of reach; they now scroll.
- `CompareMaps` layer pickers shorten long names instead of running off a phone's screen.
- The demo catalog opens with layers in the "catalog chosen" viewer, and its all-day loop item draws where the map looks.

## [0.57.1] - 2026-12-12

### Fixed

- Checkboxes, radio groups, sliders, swatch pickers and panels placed on their own use the library's typeface (they fell
  back to the browser's serif font outside a panel or page).
- `ConfirmDialog` spaces its content (text, a checkbox, the type-to-confirm field) instead of stacking it edge to edge.

## [0.57.0] - 2026-12-12

Every compound component is now built from the library's own base components. Before this release, tool panels,
filters, share dialogs and portal pages hand-made their own selects, checkboxes, sliders, colour pickers and panel
boxes; those copies are gone, and a test stops them coming back.

### Added

- Base inputs, all on one `Field` (label, hint, status message, box) with the same `sm`, `md` and `lg` sizes:
  `Select` (with option groups), `NumberField` (commits on Enter or blur), `ColorInput` (or `swatchOnly` for a colour in
  a row), `Checkbox`, `CheckboxGroup`, `RadioGroup` (`list` or `cards`, with icons and descriptions), `Slider` (value
  shown in words) and `SwatchPicker` (tiles, ramps or colours, with an "any colour" swatch).
- `Field` is exported, so an app can wrap a control the library doesn't have and still get the label, hint and error
  wired for screen readers. `TextField` gains `multiline`, `rows`, `size`, `maxLength`, `selectOnFocus` and `inputRef`.
- `Button` variant `link` (an inline text action) and `collapse` (icon only in a bar on phones).
- `PanelBox` (the panel surface without a header), `CardLink` (a whole card that opens something), `Card` `media` and
  `as`, `CopyList` and `CopyRow`, `FilePicker`, `PlayButton` and `CopyButton` `tooltip` are exported for apps to use.
- `SearchBox` `size` and `variant="hero"`.
- `VisuallyHidden`: text for screen readers only.
- `ConfirmDialog` `confirmText`: the reader types a word, such as a site's name, before the confirm button turns on.
- Gallery pages for every new piece under Components, and stories for text field sizes, multiline and custom controls.
- A test (`src/base-components.test.ts`) that fails when a component or gallery story writes a raw button, select,
  textarea or input, or copies a base component's class name, outside the base components.

### Changed

- The stylesheet is split by component into `src/styles/*.css` (tokens, base, layout, buttons, inputs, feedback,
  overlays, navigation, display, map, data, catalog, portal and so on). The package still ships one `styles.css`.
  A computed-style comparison of every gallery story at desktop and phone widths checked the split.
- Field boxes are sized by their border edge, so a `md` field is 2.25rem tall like a `md` button (it was 2px taller), and
  an empty status message no longer leaves a gap under every field.
- `Dropdown` `triggerClassName` now adds to the trigger's classes instead of replacing them; `triggerVariant` picks the
  button look.
- Tool panels (symbology, measure, bookmarks, basemaps, layer list), the feature filter, attribute table, chart, time
  sliders, catalog browser, compare maps, data catalog facets, share and ownership dialogs, members, groups, content,
  activity and site settings use the base inputs above, so they share one look, size scale and focus style.

### Removed

- CSS that no component used any more, and declarations that a later rule for the same selector always overrode. The
  stylesheet is about 750 lines shorter, with the new components' styles included.

## [0.56.0] - 2026-12-12

Cleanup: one gallery page per component, grouped the way the package is, and docs that say each thing once.

### Added

- `Stack` and `Group`: vertical and horizontal flex layouts with a `gap` from the spacing scale (`xs` to `xl`), `align`,
  `justify` and `wrap`, so apps stop writing one-off flex wrappers.
- Spacing tokens `--rgl-space-xs` to `--rgl-space-xl`.
- Gallery: a Getting started page (install, styles, the map worker, a first map, theming, catalogs and sign-in), and a
  Spacing and depth page under Foundations.

### Changed

- The gallery is regrouped: Introduction, Getting started, Foundations, then Components (Buttons, Inputs, Feedback,
  Overlays, Navigation, Data display), Layout, Map, Data, Catalog, Portal, Web maps and Templates. Each component has its
  own page with an interactive playground first and its variants and states after, instead of a few long pages mixing
  unrelated pieces. The separate Playground section is gone: its stories are the first story on each page.
- README is short: what the library is, install, a first example, and links to the gallery and the reference docs.
  The outside-services and privacy notes moved to SECURITY.md.

### Fixed

- Components made with `forwardRef` and the library's contexts are marked side-effect free, so bundlers drop the ones an
  app doesn't import (an app with one `Button` is 1.6 kB of library code, down from 1.8 kB).

## [0.55.0] - 2026-12-12

A stronger base: the compound components now build on the library's own buttons instead of hand-made ones, so every
button in every panel, dialog, page and template lines up, sizes and behaves the same way.

### Added

- `Button`: `size` (`sm`, `md`, `lg`), `fullWidth`, `iconEnd`, and `loading` (a spinner in the icon's place, `aria-busy`,
  clicks ignored). Text labels are trimmed to their capitals and icons held on their middle by the button itself, so
  callers no longer wrap them in `CapIcon` and `rgl-trim`.
- `IconButton`: a square button with only an icon and a required `label`; `ghost` (default) or `outline`, two sizes.
- `ButtonLink`: a link that looks like a button; `external` opens a new tab safely and says so to screen readers.
- `buttonClassName()`: the same look for elements the library doesn't render, such as a router's link.
- `CopyButton`: copies a value (or a function's result at click time); success shows on the button and is announced.
- `ActionButton` takes `variant` and `size` like `Button` (`kind` still works, deprecated).
- `CapIcon` and `SiteFooter` are exported.

### Changed

- About 110 hand-made buttons and button-styled links across panels, dialogs, portal pages, tools and templates are now
  `Button`, `IconButton`, `ButtonLink` or `CopyButton`. Plain-text labels move up to a pixel to sit on the optical
  middle; nothing else moves.
- The package's exports are grouped the way the gallery is (components, layout, catalog, map, time, tools, data,
  discovery, auth, portal, web maps, templates, core). Nothing was removed or renamed.

### Fixed

- The Billing link on Organization > Status and My content's Add content link now pass their address through
  `safeHref`, like every other link the library draws.
- External button links (Change password, Billing, Open full map, Preview) tell screen readers they open a new tab.

## [0.54.0] - 2026-12-12

### Added

- `pnpm size` (part of `pnpm check`): builds small apps against `dist/` and fails when one outgrows its gzipped budget, so
  a page with one Button stays at about 1 kB of library code.
- The Release workflow can publish an existing tag to npm when run by hand, and takes a one-time `NPM_TOKEN` for the
  first publish (before trusted publishing can be set up). Steps in the README, Releasing.
- Gallery Playground: one page per component (buttons, chips, avatars, form controls, notices, dialogs, navigation,
  cards, the hero, maps, compare, time slider and the explorer app) with a live control for every prop, a props table,
  and story-frame controls to change the width the component gets.
- Gallery toolbar: accent colour (the brand swatches), text size (87.5 to 150%), and screen sizes from a 320 px phone to
  a 2000 px desktop.
- `Dropdown` `labelAsText`: names the trigger with visually hidden text instead of `aria-label`, for triggers whose
  visible content isn't their name. The account menu uses it, so its avatar initials no longer contradict its name.

### Fixed

- Buttons, cards, avatars, segmented controls, switches, tabs, text fields, data links, the action bar and map
  attribution used the page's font, not the library's, when placed on their own.
- Phones: an item page's description no longer clips when it holds a long code line (the code block scrolls and is
  keyboard-focusable); the item header's contours no longer widen the page; a header with search wraps instead of
  squeezing its title; facet counts stay inside the panel; compare labels no longer overlap; the Site settings logo and
  tab-icon fields stay inside their panel at 320 px; a text field's long hint wraps instead of widening it.
- An empty dataset-card footer draws no divider.
- Gallery stories: the time explorer opens where its forecast layer draws, empty tool panels keep their full height, and
  trigger buttons no longer stretch across the page.

## [0.53.0] - 2026-12-11

### Added

- `EmbedMapApp`: a bare map for other sites to show in an iframe: layers, legend, feature details and an "Open full map"
  link, no header. It opens on the view in its URL (`#map=...&layers=...&time=...`, `legend=0` hides the legend), and
  page scrolling passes over it (two fingers or Ctrl + scroll move the map).
- `EmbedButton`: "Embed this map", with the iframe code for the current view, layers and time; pick a size, the legend
  and the frame's name for screen readers, then copy it or preview it. `CatalogExplorerApp` shows it when given
  `embedUrl`.
- `embedUrl`, `parseEmbedHash` and `embedSnippet` for building the same code yourself. The snippet accepts only http(s)
  or relative URLs and plain sizes, and escapes everything it writes.
- Gallery: "Embed map", "Embed in a page" and "Explorer with embed".

### Fixed

- A map overlay card that is too tall for its corner and scrolls (a long legend) can now be reached and scrolled with the
  keyboard.

## [0.52.0] - 2026-12-11

### Added

- `StoryMapApp`: a story map template. Chapters of text sit beside the map (above it on phones); as a chapter scrolls
  into place the map moves to its view (fit a box, or fly to a point and zoom) and shows its layers and time. Each chapter
  has a Next button for keyboard and screen-reader users, and motion follows the reduced-motion setting.
- Gallery: "Story map" (a tour of the reference catalog) and "Forecast story" (the demo weather catalog).

## [0.51.0] - 2026-12-11

### Added

- `PointForecast`: click the map (or pass a `point`) to see every time-series raster layer at that spot over time: a value
  and sparkline per layer, a click on the line picks the time, and an "All values" table lists each step. Reads one pixel
  per file with range requests.
- Core helpers `sampleCogAt` and `samplePointSeries`: read the value of a COG at a longitude and latitude, for one file or a
  whole time series.

## [0.49.0] - 2026-12-11

### Added

- `Button`: the library's button as a component, in four variants (secondary, primary, quiet, danger), with an icon,
  and square when it has only an icon.
- `Card`: the dataset cards' frame for any content: picture, eyebrow, title, text and footer; the whole card is one link
  (`href`) or button (`onClick`), named by its title.
- The gallery opens on Foundations after the introduction: colours (every token, read live), type, buttons, cards, form
  controls and navigation.

## [0.48.0] - 2026-12-11

### Added

- `CompareMaps`: two maps of the same place kept in step, to compare two layers by dragging a divider (keyboard-operable
  slider) or side by side, stacked on phones. A layer picker on each side, or fixed `left`/`right` layers with short labels;
  one time slider plays both. `overlay` puts a legend or hover info inside each map.
- `MapScope`: a second map inside a `PortolanProvider` that shares the catalog, time, opacity, filters and styles but keeps
  its own map, drawn layers, problems and joins.
- The demo weather catalog (`pnpm time-catalog`, and the gallery) has a coarse copy of its temperature grid to compare with.
- A public component gallery at https://earthal-labs.github.io/regolith-ui/: Storybook with a new landing page and the
  library's logo, published from `main` with its own copy of the reference catalog and a demo weather catalog, so the time
  slider, animated raster and wind stories play for every visitor (`pnpm build-gallery`).
- `pnpm time-catalog` writes one byte per pixel: its GeoTIFFs were eight times larger than they needed to be.
- `SECURITY.md` (private vulnerability reports) and a README section on the outside services the components call
  (basemap tiles, place search), what they keep in the browser, and security notes for apps built on the library.

## [0.47.0] - 2026-12-11

### Added

- Organization-wide banner. Organization > Site has a Banner section first: turn it on, write up to 280 characters,
  pick Info, Warning or Critical, add a link, set when it starts and ends, and choose whether people may close it, with
  a preview. `SiteBar` shows it under itself on every page (portal, map, your own `SitePage`), so it reaches everyone
  with no app changes; `banner={false}` leaves it out. A closed banner stays closed on that device until its words
  change, a page left open picks up its start and end, and a return visit draws it at once from the last one seen.
  Home still fits one screen under it (`--rgl-sitebanner-h`).
- `FeaturedContent.banner` (`BannerContent`), checked by the engine (`bannerFields`, `BANNER_MAX`): plain text, a
  known tone, a safe link, an end after the start. A banner that is off reaches administrators only.
- `Banner`: the strip on its own, in three tones, with an optional link and close button, for any page.

## [0.46.2] - 2026-12-11

### Security

- A member whose role may manage members, but holds fewer privileges than an administrator (a custom role), could
  invite an administrator or give any member, themselves included, the Administrator role. The portal engine now
  refuses (403) to invite with, give, change or remove a role holding a privilege the caller lacks. Organization >
  Members and the invite dialogs offer only the roles the person may give (`rolesWithin`). Built-in roles were not
  affected: only Administrator manages members.

## [0.46.1] - 2026-12-11

### Fixed

- A tall layer row (a two-line title) can be dragged past a shorter one to the very top or bottom of the Layers list.
  The new place now follows the dragged row's leading edge, not its middle, which never got past a shorter row's.

## [0.46.0] - 2026-12-11

### Added

- `usePaged(items, size, label, reset)`: one page of a long list and its `Pagination`, back to the first page when
  `reset` (a search, a filter) changes. My content (12 cards a page), Groups (12), a group's members (20),
  Organization > Members (25), Roles (20) and each kind of Health finding (20 datasets) use it.
- `listActivity({ since })` on portal adapters (engine, memory, HTTP `GET /activity?since=`). Organization > Activity
  opens on the last 30 days, with a period menu (7, 30, 90 days, a year); it also filters what an older server sends.
- A map the catalog publishes (`regolith:webmaps` or the older `regolith:viewer`) gets Edit details and Delete in its
  More actions menu for people who may edit it, through the portal adapter's `updateItemDetails` and `deleteItem`.

### Changed

- When the cards fill the window, a short last page keeps a full page's shape (hidden placeholders take the empty
  places), so a lone card is the same size as on any other page.
- My content counts a web map as yours when you saved it, or when the catalog publishes it and every layer in it is
  yours. All content lists everything you can open, web maps and unlisted collections included.
- Health hides accepted kinds of finding: when everything left is accepted it says "No problems found". Check now
  clears the accepted list, so each kind comes back to accept or fix.
- Copy and share buttons show success on the button itself (a tick and the success colour) and add no text beside
  it, so nothing moves. `ShareButton` uses `useCopy`. A web map page's Share card is the same copy row as a dataset's.
- Dragging a layer is smoother: the other rows slide out of its way, the new place is judged against where the rows
  were when the drag began (no flicker), and the row can't be dragged out of the list.

## [0.45.0] - 2026-12-11

### Added

- `listItemOwners` on portal adapters (engine, memory, HTTP `GET /items/owners` with the `owner` feature): every owner
  the caller may see, by item id. `PortalProvider` reads it and shares it through `ItemOwnersContext`, so cards and item
  pages name an item's owner by the member's own name before the catalog's publisher, and update after Change owner.
- `readGeoParquet` reads a plain Parquet table with `allowPlain` (rows without geometry). An item's Data tab uses it, so
  tables joined to boundaries by a key show their rows instead of an error.

### Changed

- Cards in a grid are all the same size: two lines of title, two of summary, one row of tags and the footer always
  take the same room, whatever a card has to show.
- My content shows who an item is shared with as one icon (padlock, building or globe), with the words as its label
  and tooltip.

## [0.44.0] - 2026-12-11

### Added

- A collection can group its items under subcatalogs (one per forecast day, say), as Portolan asks once a collection
  holds twenty or more items: the loader follows the collection's `child` catalogs (two levels) and adds their items
  in link order, so a grouped time series loads, lists and plays like a flat one. Items read from the stac-geoparquet
  mirror find their JSON through those links too.
- Organization > Status: an administrator can Accept a kind of finding the catalog can't truthfully fix (say, a link
  to a source that publishes no catalog). Accepted kinds sit in a closed Accepted row with Undo, out of the counts.
  Stored as `acceptedFindings` in the organization settings.

### Fixed

- Status rows named a field ("canonical", "updated") under each dataset; only file and host names show there now.

## [0.43.0] - 2026-12-11

### Added

- Item pages keep Edit details, Change owner, Upload new version and Delete in one More actions menu beside Share,
  for datasets and web maps alike. Change owner (administrators) hands an item to any active member.
- The item details editor takes a new thumbnail (PNG, JPEG, WebP or GIF up to 1 MB) when the adapter has
  `updateItemThumbnail`.
- Portal adapters: `getItemOwner`, `setItemOwner` and `updateItemThumbnail`; the HTTP adapter speaks them with the
  `owner` and `thumbnail` features. The activity log records owner changes.

### Changed

- Web map item pages match dataset pages: the same Details rows (with Covers), Delete moved into the More actions
  menu, and the owner from the portal. A map published in the catalog takes its publisher, dates, licence and time
  span from its layers, so its card and Details are filled in, and its summary doubles as the description.
- Home's button reads "Browse catalog".

### Fixed

- An item page with an animated thumbnail kept the picture beside the title instead of stretching it under the band.

## [0.42.1] - 2026-12-11

### Fixed

- Organization > Status: a finding without a plain name showed its specifics as "'…'" in the row title. It now uses the
  checker's own words up to its advice, and source, last-updated and long-list findings get plain names.

## [0.42.0] - 2026-12-11

### Changed

- Organization > Status groups the catalog check's findings: one closed row per kind of problem (worst first, then the
  most common), with how many datasets it touches. Opening a row shows the checker's advice once and one line per
  dataset naming the files involved, so a check with hundreds of findings reads as a handful of rows.
- `FormSections` sections take an optional `icon` shown before the title.

## [0.41.0] - 2026-12-11

### Changed

- Account: Sign out (and Change password, when the deploy links one) sit beside Edit profile in the Profile card; the
  Sign-in section is gone.

### Fixed

- Organization > Status: the Usage numbers were unstyled since 0.40.0 (their base rules went out with the old Account
  card's). The stat strip has rules of its own again.

## [0.40.0] - 2026-12-11

### Changed

- Account is a plain settings page: one column of cards under the title. Profile (picture, name, email and Edit profile,
  then role, member since, last sign-in, items and groups as rows), Sign-in (change password, Sign out) and Delete
  account, each action at the right of its row.
- Home goes back to the full-height band with Recently updated beside the title on wide screens (0.38's full cards
  under a shorter band are gone). Each row now has a larger picture, a line of summary, and the item's kind and age.

## [0.39.0] - 2026-12-11

### Fixed

- Organization > Status: when the first catalog check fails, the panel shows why and no longer also says "Never
  checked" and "Not checked yet".

## [0.38.0] - 2026-12-11

### Changed

- Home on wide screens: a shorter band, then the three most recently updated items as full catalog cards filling the
  rest of the screen (in place of the small Recently updated panel). The band's text sits where the catalog's does, so
  moving between the two pages moves nothing. Phones are unchanged.
- Cards in a row are the same size: picture, text and footer line up across the row whatever each description's length
  (catalog, My content, groups, featured, Home).
- Item pages (datasets and web maps): the tabbed card ends with the side column, and grows past it only for a tab with
  more to show. The Overview text fills the card, with View more for the rest (`Expandable` `fillTo`).
- Account on wider screens: the person's card at the left (picture, name, role, numbers, actions), the profile beside
  it. The profile's explanation and the role's description are gone.
- Members: the only administrator's role is shown fixed, and they can't be disabled or removed from the table, so every
  site keeps an administrator (the server already refused it).
- The site brand hook keeps a title a deploy saved in `<html data-rgl-title>`, for deploys that set the cached name and
  icon before their scripts load.

## [0.37.0] - 2026-12-11

### Added

- Dataset history: a History tab on item pages lists the versions in Portolan's `versions.json`, with Restore on
  older ones (`ItemHistory`, `useItemVersions`, `RowList`).
- The item band's More menu: Upload new version (`updateHref`) and Delete, each shown only to people who may.
- Saved styles: Save in the symbology panel names a style and keeps it with the dataset as a Portolan style asset,
  optionally the one maps open with (`styleFromMap`, `PortalAdapter.saveItemStyle`).
- Organization gains Roles (custom roles from the privilege list), Access (who can join, starting role, default sharing
  and licence), Status (usage and a catalog check) and Activity (who did what) tabs, each when the backend offers it.
- Organization > Site gains Organization (name, contact, credit), Maps (basemap, opening area, units) and Footer links;
  `SiteFooter` shows the links on portal pages and the map viewer opens with the map defaults.
- Item pages show a hand-written README (Portolan's generated one repeats the page, so it is skipped), bucket addresses
  under Use in your GIS, and the original file when the collection keeps one (`source` role).
- `createHttpPortal({ features })` and the optional routes in docs/portal-api.md.

### Fixed

- Menus in the item band open past its foot instead of being cut off.
- Short portal pages keep the footer at the bottom of the window.

## [0.36.0] - 2026-12-11

### Changed

- The site bar's one tab says "Catalog" (it leads to the datasets page).
- The user menu starts with Account: Account, Notifications (when there is that page), My content, Groups, Organization.
- Item pages no longer show the parent catalog's name next to the kind.
- Home and the datasets page share the same band insets, spacing and line height, so moving between them moves nothing.
- An item's own licence (say "Public domain") no longer blocks saving its other details; only a licence typed in the
  editor is checked.

### Fixed

- The item details editor, opened from an item page, lost its Cancel button (white on white) and drew Save like plain
  text: the item band's button styles reached into the dialog. They stop at dialogs now, and `pnpm smoke` checks that
  buttons in an open dialog are readable.

## [0.35.0] - 2026-12-11

### Fixed

- Dataset cards show the collection's `regolith:summary` (the line written for cards), falling back to the
  description's first sentence, as docs/catalog-conventions.md always said. They used to cut the description.
- The item page's "Covers" row reads a short span to the day ("Dec 8 – 15, 2026") instead of "Dec 2026 to Dec 2026",
  a long one by month, and one date once. Dates are read in UTC, so a midnight-UTC day doesn't slip back a day.

### Changed

- The README's install example pins the current release, and `pnpm check` (`release:check`) now fails when it
  doesn't. The "One top bar" section describes today's bar (one Datasets tab, Account in the menu, no back arrow).
- No third-party product names in comments, tests or the changelog.

## [0.34.0] - 2026-12-11

### Changed

- Thumbnails drawn from a dataset's data are kept in the browser between visits, so a reload paints every card at once
  instead of reading each dataset's data again. A kept thumbnail is drawn again when the collection's JSON changes (an
  edit or a push) or after six hours (series data changes without it), and shows meanwhile. They are encoded as WebP
  where the browser can, about a fifth of the PNG size, and take at most about 1.5 MB of the site's local storage,
  oldest out first.

### Added

- `configureThumbnailCache({ enabled, maxAgeHours, keep })` and `clearThumbnailCache()`: switch the cache off, change
  its age, or keep only some collections (an app with restricted data should keep only public ones, since browser
  storage outlives a sign-out).

## [0.33.0] - 2026-12-11

### Added

- `FormActions`: the one footer for every form. A grey Cancel on the left and a primary Save on the right, which shows a
  spinner while saving and then "Saved" or "Couldn't save". Used by item details, profile, groups, sharing, saving a map,
  the Site page and the featured editor.
- `FormSections`: a long form in sections, one open at a time, each closed row showing what it holds now. Item details and
  Organization > Site use it.

### Changed

- Item pages and web map pages say "View" instead of "Open in map" / "Open in Map Viewer".
- Featured content is groups only: Organization > Site no longer picks single datasets (feature a dataset by putting it in
  a featured group). The public featured endpoint now returns each featured group's visible items (`groupItems`) so Home
  can show them. The "Featured groups" section only appears while Home shows featured groups.
- Logo and tab icon fields hold their upload and remove buttons inside the box, so they line up with the field.
- Less help text: field hints, lead paragraphs and the "How to add it" notes under "Use in your GIS" are gone
  (`DataUrls` loses `showHowTo`).

### Fixed

- Phones no longer zoom into a form field on focus: fields use 16 px text on touch screens.

## [0.32.0] - 2026-12-11

### Fixed

- A reload no longer shows a catalog from before an edit. The catalog is now always rechecked with the server (a quick
  "not modified" when nothing changed), because a catalog served without a Cache-Control header was reused from the
  browser cache for hours, so saved item details seemed to revert. Refreshes also update the browser's copy.

### Added

- `SiteSettings`: Organization > Site as one short form (Brand, Home page, Featured) with one skeleton while it loads, one
  Save bar that stays in view while there are changes, and the Home preview in a dialog. `FeaturedPicks` is the featured
  datasets and groups picker on its own; `AccentPicker` takes `hex` and `hint`.
- `displayName`: the one name shown for the signed-in person (profile name, then the sign-in provider's, then the email),
  so the user menu, Account and member lists show the same initials and colour.
- `UserMenu` `signOut` and `SiteBar` `signOut`: `useSiteNav` leaves Sign out out of the menu when it leads to the portal's
  Account page, which has it.

### Changed

- User menu: the person's name heads it (not their email), and its avatar is the same `Avatar` as everywhere else.
- Account: Sign out and Delete account sit under Edit profile in the person's card; the Groups and Sign-in sections are
  gone (a sign-in link, when given, is a row of the profile).
- Members: the role filter comes first, then the search, as on My content and Groups, with no visible label. Phone rows
  show the role picker and the last sign-in under the name, and the status only when it isn't Active.
- Datasets on phones: Add data on the left, Filters on the right, and Sort by at the top of the Filters sheet.
- My content uses the same cards and loading cards as Datasets.
- Phones: an item page's band runs the full width of the screen, right under the site bar.
- Home, with nothing featured: the catalog's maps first, then its datasets. A web map's picture is its base layer, not an
  overlay drawn over it.
- Loading: Account and Members hold their space with one block of the right size.

## [0.31.0] - 2026-12-11

### Added

- `InviteMembersDialog`: one Invite members button, with a switch between one person (email, name, role) and many from a
  CSV file. `InviteDialog` and `BulkInviteDialog` take `lead` and `heading`.
- `ItemTerms`: the licence and terms of use as their own Terms tab on dataset and web map pages, saying so when the
  catalog gives no licence.
- `HomeStats` is exported for pages of your own; it is no longer on the Home page.

### Changed

- Home has no number tiles. On phones its band is as tall as its words and the featured list takes the rest of the screen.
- The site bar is one row on phones too: the name, the tabs, then the user menu (the tabs had a row of their own).
- Organization has one Site tab: the site's brand, then its Home page.
- The Home page preview is drawn in a laptop-sized frame, so it shows the page as it really looks, on any screen.
- Item tabs: Fields and Layers without counts; Terms moves out of Overview into its own tab after Files.
- Account: no colour band on the profile card; the numbers sit in a row along its bottom; Sign-in details, Sign out and
  Delete account are one section; Edit profile sits beside the name.

### Fixed

- Account on phones: a long email address no longer turns the heading into a large link, and the number tiles no longer
  stretch to four lines.

## [0.30.0] - 2026-12-10

### Added

- Edit on item pages. A dataset's owner (with content:edit-own) or anyone with content:edit-any gets Edit beside Share
  when the portal saves details (`updateItemDetails`): title, summary, description, terms of use, acknowledgements, tags
  and licence, with the Markdown editor; the catalog is read again after saving. A saved web map's editors get Edit for
  its title, summary, description and tags, saved through the web map backend.

## [0.29.0] - 2026-12-10

### Added

- Standard item sections (`src/data/itemSections.tsx`), shared by dataset and web map item pages so every item reads the
  same way. The Overview tab holds a summary lead (`regolith:summary`, shown only when it says more than the description's
  opening), Description, Terms of use (licence and `regolith:terms`) and Acknowledgements (`regolith:acknowledgements` and
  the providers). Description, terms and acknowledgements render as Markdown.
- `ItemDetails` takes `owner`, the name to show as the item's owner (a portal's sharing owner).

### Changed

- The Details card lists the same rows on every item, in the same order (Type, Owner, Published, Updated, then the
  item's own rows and Licence), and says "Not given" for what the catalog doesn't record.
- Dataset item pages drop the Covers/Format/Size/Licence tiles; those facts are in Details.
- Dataset and web map item pages share one gap between the hero and the tabbed panel.

## [0.28.0] - 2026-12-10

### Added

- `BulkInviteDialog`: administrators invite many people from a CSV file, from an Invite from CSV button beside Invite
  members. It offers a template, reads a header row in any column order (email, name or first and last name, role) or
  none, and checks every row before sending: bad emails, unknown roles, people listed twice, people already members or
  invited, and the template's example rows. It sends in batches with a progress bar, then lists what wasn't invited
  and why, with a download of those rows to fix and upload again. Workbooks that aren't CSV are refused with how to save one.
- `PortalAdapter.inviteUsers` (optional) and `POST /users/bulk`: one call for many invitations, each succeeding or failing
  on its own. `createPortalEngine`, `createMemoryPortal` and `createHttpPortal` have it; without it the dialog invites
  one person at a time.
- In `/core`: `parseCsv`, `toCsv` (which defuses spreadsheet formulas), `planInvites`, `inviteTemplateCsv` and
  `MAX_BULK_INVITES`.

### Changed

- Invitations keep names under 200 characters and collapse runs of spaces in them.

## [0.27.0] - 2026-12-10

### Added

- Account > Edit profile: people change their own name and picture (an https address, or their initials).
  `PortalAdapter.updateMe` (`PATCH /me`) and `engine.updateMe`; a sign-in only fills a name or picture that is empty, so
  edits stay.

### Fixed

- The Site editor test waits long enough under CI load.

## [0.26.0] - 2026-12-10

### Added

- `Markdown`: catalog text in Markdown (headings, emphasis, links, lists, quotes, code, rules and tables), built as
  elements without ever turning HTML into markup; links go through `safeHref`. `markdownText` gives the plain words.
- `MarkdownEditor`: a Markdown text box with a formatting tool bar (headings, bold, italics, strikethrough, code, link,
  lists, quote, table, divider), Ctrl or Cmd with B, I and K, and a Write/Preview switch.
- `ItemDetailsEditor`: edit an item's title, summary, description, terms of use, acknowledgements, tags and licence.
  `PortalAdapter.updateItemDetails` (`PATCH /items/:id/details`) saves a dataset's; `engine.canEditItemDetails` says
  who may. `applyItemDetails`, `itemDetailsOf` and `itemDetailsFields` (core entry) write and read the fields.
- Catalog conventions `regolith:summary`, `regolith:terms` and `regolith:acknowledgements` for the item page's
  standard sections.

## [0.25.0] - 2026-12-10

### Added

- `DataCatalog` `fill`: on wide screens the two rows of cards share the room under the tool bar, so Datasets ends with
  the window; the portal's Datasets uses it.
- `Expandable` `fill`: the collapsed box grows to the bottom of the window. The item and web map Overviews use it, with
  wider text.
- `ItemSkeleton`: an item page's shape while the catalog loads, instead of a blank page.
- Home: the numbers are tiles (datasets, maps, sources, latest change) and wide screens show the three most recently
  updated items beside the title.

### Changed

- Account is a settings page: the person's card with their items, groups and start date, then Profile, Groups,
  Sign-in and Delete account sections, each with a short explanation beside its card.
- Web map item page follows the dataset page: Overview and Layers tabs, Details (owner, published, updated, layers),
  Tags and a Share card with the map's link.
- Datasets shows only Add data in its tool bar (New map is gone).
- One loading pattern: content on its way shows placeholders in its own shape with the same shimmer (a `Loader`
  block is now placeholder lines), and spinners appear only inside buttons and fields or as a short note over a map.
- Initials made from an email use the part before the @, so the avatar menu and the Account page agree.

### Fixed

- No empty scroll-bar stripe on any portal page (the reserved gutter is gone).

## [0.24.0] - 2026-12-10

### Added

- Organization > Site (`SiteEditor`, needs `portal:configure`): the site's name, shown in the site bar and the browser
  tab, a logo before it, the tab icon, and an accent colour from ready-made swatches or any colour. A pale colour is
  darkened just enough to keep white text and links readable (4.5:1), and the Home band's gradient follows it. Logos and
  icons are an address or a small uploaded file. The page previews the draft while it is open; Save makes it everyone's.
- `SiteBrand` (`FeaturedContent.site`), kept by the portal engine with `siteBrandFields`, and `useSiteBrand`,
  `useApplySiteBrand`, `brandColorVars` and `readableAccent` for apps of their own. `SiteBar` uses the brand on every page
  and remembers it on the device so a return visit shows it at once.
- `HomePreview`: Organization > Home page shows the Home page as it will look, beside the fields, changing as you type.

### Changed

- The Home page's "Title" field is now "Headline", so it isn't mistaken for the site's name.

## [0.23.0] - 2026-12-10

### Added

- `Expandable`: a box of a set height (or a maximum, with `fit="max"`) whose longer text fades out under a View more
  button. The item page's Overview and the web map page's Description use it, so an item page keeps one height.
- `OrganizationPage` `sections`: extra Organization pages (an install receipt, billing, anything a deploy adds), each
  optionally limited to a `privilege`, as tabs beside Members and Home page; `CatalogPortalApp` passes them on as `organizationSections`.
- Signing out from the avatar menu asks first.
- A dataset opened on the map gets the web map's bar (site name left, the dataset's title centred, the user on the right)
  and, for a dated dataset, the time slider straight away.

### Changed

- Datasets: no headline numbers under the search, New map and Add data lead the tool bar where the count was, featured
  rows stay on Home, and a shorter band, wider card pictures and four options per filter group keep it close to one screen.
- Organization: Members and Home page are tabs under the heading instead of a toggle beside the search.
- Account: a profile card beside your groups, Sign out in the heading and a separate Delete account panel.
- Web map item page: Description and Layers in one panel beside the details, without the summary tiles and tabs.
- Dialogs have more room at the top.

### Fixed

- Home keeps no empty stripe for a scroll bar it never shows.
- Datasets no longer jumps up as the catalog loads (the hero held a place for numbers it no longer shows).

## [0.22.0] - 2026-12-10

### Added

- `OrganizationPage`: the Organization page laid out like Groups and My content, with its heading and Invite members,
  then a Members / Home page toggle beside the search. `MembersTable` takes `pageTitle` and `toolbarStart` for it.
- A New map button beside Add data on Datasets (with `mapHref`), now that the map has no tab.

### Changed

- The site bar's only built-in tab is Datasets: the site's name leads Home, and the Home and Map tabs are gone.
- The home page drops its "Open the map" button (`mapHref` on `HomePage` is ignored).
- Home and Datasets no longer flash the default title and tagline while the saved home page loads: they show quiet
  placeholders, or the text this device saw last.
- Settings is now Account: a profile card with role, last sign-in and groups as rows, then Sign-in and a separate
  Delete account card.

## [0.21.0] - 2026-12-10

### Added

- `Pagination`: Previous, page numbers and Next under a list of results. `DataCatalog` shows six datasets a page
  (`pageSize`, 0 for all) in at most three columns, and goes back to page 1 when the search, filters or sort change.
- `SiteBar` `homeLink` (and `useSiteNav().homeLink`): the site's name links to the portal's first page.
- Web map item pages get the dataset page's dark header band and at-a-glance tiles (layers, bookmarks, dates, basemap).

### Changed

- The map viewer's top bar has no page tabs: the site's name (a link Home) on the left, the map's title centred and the
  user menu on the right. `links` still adds tabs when given.
- Bookmarks and Measure open with a button; the name field and the readout appear once it is pressed.
- Map panels share one short empty state: a few words and one brief line (Layers, Legend, Bookmarks, Filter, Measure,
  Details, Download, Save).
- Portal pages keep room for the scroll bar, so a page that grows past the window no longer shifts sideways.

### Removed

- `SiteBar` and `SitePage` `back` and the `SiteBack` type: no back arrow sits beside the site's name any more (it shifted
  the name as pages changed). The tabs, the site's name and the browser's Back are the way around.

## [0.20.0] - 2026-12-10

### Added

- `homeDefaults` on `CatalogPortalApp` (and `defaults` on `HomePage`, `useHomeText`): what Home and Datasets say until an
  administrator designs the home page, so a fresh install can open with its own words instead of the catalog's title.
- `SiteBar` `center` (something centred in the bar, hidden on phones) and `fluid` (the full window width).
- `ActionItem` `group` (a thin line between groups of tools) and `end` (pinned to the bottom of a vertical bar).
- `catalogStats(collections)`: the numbers both heroes show (datasets, maps, latest change).
- `BulkShareDialog` `choices`: pick the items inside the dialog.

### Changed

- **One hero.** Datasets shows the same title, line of text and numbers as Home (the administrator's title and
  tagline when set), in the same type sizes; only the buttons differ. The catalog band keeps two lines for its text so
  the search never moves, and phones show three topic tags in one row on both.
- **Item pages** open on the heroes' dark contour band (kind, title, publisher, actions, the framed picture), with fact
  tiles under it (covers, format, size, records or licence). Web addresses in a description become links, and blank
  lines start new paragraphs.
- **Map viewer tool bar** reads top to bottom: Layers, Basemap, Legend, Bookmarks; a line; Filter, Measure, Details;
  then Download and Save pinned to the bottom. Legend has a list icon. Save without permission shows the same compact
  empty state as the other panels, with Sign in. The bar runs the full width with the map's title centred.
- **My content** is laid out like Groups: My content or All content, a search, Add content at the top, then cards (or
  an empty state). Own cards say who each is shared with; "Share several" shares a few at once.
- **Settings**: a profile banner (avatar with the user menu's initials, name, email, role, member since, last sign-in,
  groups), then Your groups and Account side by side. Sign out and Delete account each ask first.
- The toggle and search on Groups and My content share one height and line.

## [0.19.0] - 2026-12-10

### Added

- **Delete account in Settings.** `PortalAdapter.deleteAccount()` (optional; `DELETE /me` in the HTTP adapter, and in
  the engine and memory portal) lets a member leave for good. It is refused while they own items or groups or are the
  last administrator; Settings shows the button only when the backend offers it, and signs out after.
- **Animated thumbnails.** An asset with roles `thumbnail` and `animated` (a GIF or animated WebP) plays on cards and
  rows unless the person prefers reduced motion; `Thumbnail` takes `animatedSrc`. See `docs/catalog-conventions.md`.
- `PageHeader`, and the hero pieces `HeroSearch`, `HeroTopics`, `HeroStats` and `HeroBackdrop`.
- `WebMapSavePanel` and `WebMapTitle`.

### Changed

- **Save moved to the map viewer's tool bar.** Save, Save as, Map details and New map sit in a Save panel at the top of
  the tool bar, as in other web map viewers; the header keeps the map's title and "Unsaved changes". "Save a copy" is
  now "Save as". `WebMapControls` (the header version) stays for apps that want it.
- **Home and Datasets share one hero.** Same band, contour backdrop, search box, tag pills and numbers; the catalog's
  stays shorter. The contour lines are now real contours of a made-up terrain (index lines stronger), not concentric
  rings. Home drops the fanned dataset cards, and its title lines up with the site name again (the cards' padding had
  pushed it left).
- **My content, Groups and Settings look alike.** One page header (title, count, main action on the right); Groups'
  Create group moved there. Settings uses the full width: Profile (now with last sign-in) and Your groups side by side,
  then an Account card with Sign out and Delete account.
- **One empty-state design in the map tools.** The map viewer's Layers panel uses the same compact empty state as
  Legend, and Downloads lost its subtitle.

## [0.18.2] - 2026-12-10

### Fixed

- **Sign out works with Cognito again.** Cognito now lists its logout page as the standard `end_session_endpoint`, so
  `signOut` sent it `post_logout_redirect_uri`, which Cognito answers with a bare error page. A Cognito issuer now always
  gets its own `logout_uri`.
- **Members show their real last sign-in.** `claimMembership` takes `signedInAt` (the token's `auth_time`) and keeps it
  as the member's `lastSeen`, once per sign-in; before, nothing wrote it and every member read "Never".
- **The user menu opens on the page you are on.** It used to focus (and so highlight) the first entry, My content, on
  every page. The current page now has its own light fill, and hover uses a neutral one.

## [0.18.1] - 2026-12-10

### Fixed

- **The data viewer's table no longer draws over the filter on phones.** A docked table keeps a fixed height on wider
  screens (v0.17.0); stacked on a phone that height let it spill over the panel below. `pnpm layout` now has a `spill`
  check for any layout region whose content runs out of a box that neither scrolls nor clips.
- Attribute table rows stay on one line: long values end in an ellipsis and show whole on hover, instead of wrapping each
  row to three lines on phones. The table keeps its place while its collection loads.
- On narrow phones (480 px and under), Save and Export in the top bar become icon buttons (their words stay as the
  accessible name), so the site's name isn't cut to a few letters.
- "Add condition", "Save view", "Previous" and "Next" labels sit at the optical middle of their buttons.
- `pnpm align` ignores labels that are visually hidden (kept only as accessible names).

## [0.18.0] - 2026-12-10

Home with more character, user pages that read well on phones, and widgets that explain themselves when empty.

### Added

- **Home page:** slowly drifting contour lines behind the band when there is no picture, a fanned stack of the first
  featured datasets on wide screens, the catalog's most used keywords as one-tap searches, and counts of datasets, maps
  and the latest change. Still one screen: the extras step aside on short or narrow windows, and motion stops for
  people who ask for reduced motion.
- `EmptyState` `compact`, for empty panels. `Legend`, `LayerList`, `FeatureFilter`, `Bookmarks`, `DownloadPanel` and the
  explorer's layer details now say what they are for and how to fill them instead of showing an empty box. `Legend`
  takes `empty` to replace or (with `null`) hide its message.
- `MyContent` rows carry the item's thumbnail.
- Story "Tools / Empty states".

### Changed

- **Organization members and My content are cards on phones:** each row stacks its name, role or sharing and dates in
  one block, with the actions at the top right, instead of a table that scrolls sideways.
- The My content page's visible title is the page heading (`MyContent` `headingLevel` accepts 1).

### Fixed

- Tap targets of at least 24 px (WCAG 2.2) for tag buttons, "Show all" in facets, table sort buttons, download links
  and the links in `CollectionInfo`.
- Home no longer jumps when the catalog arrives: placeholders hold the place of the tags and numbers, phones show three
  tags on one row, and the band's text starts at the top on phones.

## [0.17.0] - 2026-12-10

A layout pass for phones, tablets and desktops, measured with the new `pnpm layout` check (182 story/size pairs with
problems before, about 20 after, all of them small shifts while a catalog loads).

### Added

- `pnpm layout` (`scripts/layout-check.mjs`): every story at 320, 390, 768 and 1280 px, failing on sideways scrolling,
  elements off screen, a full-screen app that scrolls as a page, a scrollbar inside a scrolling page, layout shift
  (CLS above 0.05), phone controls under 24 px and text cut off without an ellipsis.
- `CatalogHero` `loading`: quiet bars hold the place of the title, text, tags and numbers until the catalog arrives.
  `DataCatalog` passes it.
- `ActionPanelsPlaceholder`: the action bar's (and the first panel's) place while a template waits for its tools.

### Fixed

- **The map viewer no longer scrolls as a page on desktop.** Visually hidden labels deep in a long Data list escaped
  the list's clipping and made the whole page 73 px taller than the screen. Scroll containers now contain them, and a
  full-screen shell clips anything that still pokes out.
- **The map no longer jumps sideways when the catalog loads.** `CatalogExplorerApp` drew no tool bar until the catalog
  arrived, then pushed the map 340 px right; a placeholder now keeps the bar's and the panel's place (layout shift
  0.28 to 0 on tablets and desktops).
- **Item pages no longer jump when their image arrives.** Dataset and map pages use `CollectionThumbnail`, which keeps
  the picture's box from the first frame (and draws one from the data when the catalog has none, as the cards do).
- **The share dialog no longer jumps.** It shows its form, switched off, while the item's sharing loads, instead of a
  short skeleton that grew and re-centred the dialog.
- **The top bar's tabs no longer slide sideways** when the catalog's name arrives: a quiet bar holds its place, in
  place of the word "Catalog".
- **A table docked under the map keeps one height** from loading to full, so rows arriving don't push the map up.
- Segmented controls with more options than fit (the role picker) scroll inside themselves instead of making a phone
  page scroll sideways.
- Home page on phones: "Browse datasets" and "Open the map" are two equal buttons side by side (stacked on the
  smallest phones) instead of two ragged ones, and featured items get one row each under 420 px so their titles can be
  read.

## [0.16.0] - 2026-12-10

### Added

- **One top bar on every page, with Home, Datasets and Map.** `useSiteNav({ portalHref, home, mapHref, current })`
  gives the bar's tabs (Home, Datasets, Map) and the signed-in person's menu: Notifications (with
  `notificationsHref`), My content, Groups, Organization (people who can see members or configure the portal),
  Settings, then Sign out, each only for people who can use it. `CatalogPortalApp` takes `home`, `mapHref`,
  `notificationsHref`, `settingsHref` and `accountHref`; `CatalogExplorerApp` takes `portalHref`, `portal`, `home`,
  `notificationsHref` and `settingsHref`, so the map shows the same bar. `SitePage` puts a page of your own (an Add
  Data wizard) under the identical bar; `AppProviders` is exported too.
- **A Home page** (`CatalogPortalApp` `home`, or `HomePage` on its own): one screen, never scrolling, with the
  organization's title, tagline and picture, a dataset search that opens Datasets, "Browse datasets" and "Open the
  map", and up to four featured datasets. Administrators design it on the Organization page (`FeaturedEditor` now
  includes `HomeFields`), so Home looks the same for everyone; it saves to the portal's featured record as `home`
  (`HomeContent`), which the engine cleans (text length, https or
  site-path pictures only). With `home`, the catalog moves to `#datasets` (`#datasets=<query>` opens a search).
- **Settings** (`#settings`, or `AccountSettings` on its own): the person's name, email, role and what it allows,
  member since, their groups, a link to change their sign-in (`accountHref`) and Sign out.
- **The way back sits at the bar's far left**: `SiteBar` `back` is an arrow named for where it goes ("Back to item
  details"). Item pages, a dataset's map and group pages use it in place of the "All datasets" link and the
  "Item details" button on the right.
- **"Add data" on the Datasets page**: with `addHref`, a button in the results toolbar for roles with `content:create`
  (never shown otherwise, or without a `portal`). `DataCatalog` takes `actions` for such buttons, and `initialQuery`.
- Menu items (`Dropdown`, `UserMenu`) can be links: `href`, plus `current`. `UserMenu` shows the portal's member when
  there is no sign-in provider.

### Changed

- Groups, My content and Organization moved from the tabs to the user menu. Signed-out visitors see Datasets and Map.
- On phones the top bar has two rows: the way back, name and user menu, then the tabs. Tab labels never wrap.

### Fixed

- In the map explorer, a layer switched off right after the page opened came back on by itself once the basemap had
  loaded (only the first time). `UrlStateSync` sat inside `<Map>`, which renders its children only after the basemap
  loads, so it restored the link's layers late, over the user's change. It now sits outside the map, restores layers and
  time as soon as the catalog is ready, and restores the view once the map exists.
- West of Greenwich, a daily table under an hourly slider coloured the map with the previous day: the hook re-resolved
  the table step it had already picked (midnight UTC, the evening before locally). The map, the popup and the chart now
  show the same day as the slider. New `setJoinedStep` writes one table step; `setJoinedState` still takes a slider time.

## [0.15.0] - 2026-12-10

### Added

- **Web maps**: saved arrangements of catalog layers (which, in what order, names, opacity, symbology), the view and the
  basemap, as a small JSON document (`WebMap`, format version 1) that points at collections by id.
  - A catalog publishes maps with `"regolith:webmaps"` on its root catalog.json. A catalog that only has
    `"regolith:viewer"` gets that as one map, id `catalog-map`, so the map it used to open with is still one click away.
  - `WebMapAdapter` saves them: `createHttpWebMaps({ baseUrl })` for the REST routes in
    [docs/webmap-api.md](docs/webmap-api.md), `createMemoryWebMaps` for demos and tests. Templates take `webMaps`.
  - Maps are listed beside the datasets as items of kind "Map": `DataCatalog` cards (thumbnail from the map's top
    layer), search, the Type filter, featured rows and My content. `isWebMap(collection)` and `webMapOf(collection)`
    tell them apart.
  - `CatalogExplorerApp` becomes a map viewer with `webMaps` (or `mapViewer`): it opens `?webmap=<id>` or a new, empty
    map instead of the catalog's default layers. A new map starts blank. The Layers panel (the first panel; the Data
    panel is gone from the map viewer's default tools) lists the map's layers with switches and "Remove from map", and
    its "Add data" button opens `AddDataDialog`: search the catalog, or paste the URL of a STAC collection or catalog
    elsewhere. Layers from a URL are saved with their address (`WebMapLayer.url`) and loaded again when the map
    opens; they never join the catalog's dataset lists. `MapLayersPanel` is that panel; `WebMapControls` in the header shows the title,
    "Unsaved changes", Save, Save a copy, Map details and New map (Save only for roles with `content:create` when a
    `portal` is given). The new map's id goes in the URL after its first save. Leaving with unsaved changes asks first.
  - `WebMapItem`: a map's item page (Open in Map Viewer, its layers, tags, Delete for its owner, Share).
    `CatalogPortalApp` uses it, with `mapViewerHref` for where Open goes (default: a read-only map page in the portal).
  - `WebMapSessionProvider`/`useWebMapSession`, `SaveMapDialog`, `parseWebMap`, `checkWebMap`, `catalogWebMaps`,
    `webMapCollection`, `webMapPageUrl`.
- Portal engine: `canSeeItem(id)` and `canEditItem(id)`, for a server that serves items itself (saved maps).
- `LayerList` `onRemove`: "Remove from map" beside the switches of a `choices` list.

### Changed

- Releases tag themselves: a merged version bump is tagged `vX.Y.Z` with a GitHub release once CI passes on `main`
  (`.github/workflows/release.yml`), and `pnpm check` refuses a version without a CHANGELOG section. Optional npm
  publishing with trusted publishing.

## [0.13.0] - 2026-12-10

### Added

- **The portal's rules as a headless engine** for servers (`/core`, no React): `createPortalEngine(state, { userId })`
  runs any `PortalAdapter` call over a JSON `PortalState` and hands back `toState()` and `changed()`;
  `emptyPortalState()`; `claimMembership(state, claims)` matches a sign-in to a member, an invitation (by verified
  email) or the first administrator. `engine.addItem` and `engine.removeItem` record items a backend adds or deletes.
  See "Running the rules on a server" in [docs/portal-api.md](docs/portal-api.md).
- `seedPortalState(seed)` and `MemoryPortal.toState()`.

### Changed

- `createMemoryPortal` runs the engine, so a demo and a server enforce the same code. A call that fails part way now
  keeps nothing (adding several group members, one of them unknown, used to add the ones before it).
- Narrowing a featured item's sharing below everyone takes it off the home page.
- `updateUser` changes only `role` and `status`, `createGroup` and `updateGroup` only the group's own fields: an id,
  owner or created time in the request is ignored.

## [0.12.0] - 2026-12-10

### Added

- Portal pages. `CatalogPortalApp` takes a `portal` (and `addHref`): featured datasets and groups above the catalog,
  Groups and a page per group (its datasets, searchable, and its members), My content, and Organization (members and
  the home page editor), plus Share on item pages for people who may share. Pages a role can't use leave the top bar.
- `FeaturedContent` and `FeaturedEditor` (only public datasets and groups can be featured), `MyContent` (your items,
  who each is shared with, Share one or several), `BulkShareDialog` (adds groups, never removes any), `GroupPage`,
  `sharingSummary`.
- `CollectionCard`: a dataset card filled from a collection, as `DataCatalog` shows it. `DataCatalog` takes `featured`,
  shown between the hero and the results while nobody searches.

### Changed

- `DatasetCard` with both `href` and `onOpen` calls `onOpen` on a plain click and keeps the link for new tabs.

## [0.11.0] - 2026-12-10

### Added

- **Portal: members, roles, groups and sharing**, against a provider-neutral `PortalAdapter`
  ([docs/portal-api.md](docs/portal-api.md)). `PortalProvider`, `usePortal`, `usePortalQuery`; `ShareDialog` (owner
  only, organization or everyone, plus groups; levels the role can't use are off with the reason); `GroupsBrowser`,
  `GroupCard`, `GroupFormDialog`, `GroupMembers` (add, make manager, remove, join open groups, leave); `MembersTable`,
  `InviteDialog`, `RoleSelect` (administrators see emails and change roles, others see names). Roles are privilege
  lists: Viewer, Contributor, Publisher, Administrator built in (`BUILT_IN_ROLES`, `can`, `canEditItem`,
  `shareLevels`, `canManageGroup`).
- `createHttpPortal({ baseUrl, fetch })` for a backend that implements the REST routes, and `createMemoryPortal(seed)`,
  an in-memory implementation whose tests are the reference for the visibility rules: a private group or item is
  never listed, counted or named to someone outside it, saving sharing keeps groups the saver can't see, only public
  things can be featured, and the organization always keeps an administrator.
- `<Can privilege="...">` beside `role`.
- `@earthal-labs/regolith-ui/oidc`: `useOidcAdapter` signs in with any OpenID Connect provider (PKCE, no
  dependencies), moved from Regolith's Add Data (#52). `roleClaim` reads roles from a claim.
- `Stepper` and `FileDrop` (with `acceptsFile`) for multistep forms, moved from Regolith's Add Data (#53).

## [0.10.0] - 2026-12-10

### Added

- Symbology: Layers, ⋯, Symbology opens a panel (`SymbologyPanel`, also usable alone) that restyles a layer live.
  - Vector layers: one colour, a colour per value (the 24 most common, the rest as Other), classes (natural breaks,
    equal interval, quantile, standard deviation or manual breaks, 2 to 10 classes) or a continuous ramp, by any field,
    joined forecast columns included. Point size and line width. Nulls, blanks and text in a number field are drawn as
    No data, never as zero.
  - Single-band rasters, animated loops and time series: stretch (minimum to maximum, percent clip, standard deviation,
    custom) or classes, from a sample of the current step's pixels. Animated layers restyle by swapping a colour
    lookup, so nothing is downloaded or decoded again.
  - Wind: streaks white, by speed, or coloured by another layer such as temperature where each streak is (the layer
    can stay off). The coloured field can be hidden and restyled.
  - 14 colour ramps with Reverse, a histogram coloured as drawn with the breaks marked, editable break values (checked
    to stay ascending) and class colours, Reset, and "Copy style".
- `regolith:symbology` on a collection sets its default symbology, in the same JSON the panel copies
  (docs/catalog-conventions.md). Headless helpers in `/core`: `classBreaks`, `jenksBreaks`, `stretchRange`,
  `valueStats`, `vectorColor`, `rasterSymbologyRamp`, `displayLUT`, `parseSymbology` and more.
- `RasterRamp` takes `breaks` and `colors` for classified rasters; the legend shows them as classes.

### Fixed

- A frame decoder that changed while frames were loading (a new colouring layer for wind, say) was ignored by work
  already in flight; `useFramePlayer` now always uses the latest one.

## [0.9.1] - 2026-12-10

### Fixed

- Switching the wind layer off blanked the temperature layer under it until wind came back on, with "no buffer is
  bound to enabled attribute" WebGL errors. The wind layer left a vertex attribute array enabled after deleting its
  buffer. Both custom GL layers now enable only their own attributes, reset instancing divisors, and disable what
  they enabled after drawing (`src/components/glAttribs.ts`).

### Changed

- Smoother playback: animated rasters, wind and data thumbnails decode their GeoTIFFs in a background worker (two at
  a time) instead of on the main thread, where each step took about 80 ms. In software GL, playback of temperature
  under wind went from 14 long tasks in 5 seconds to none. The worker is inlined (a `blob:` worker with geotiff in
  it, loaded only when an animated layer first decodes), so apps need no setup; a page whose CSP refuses `blob:`
  workers decodes on the main thread as before.

### Added

- `CatalogExplorerApp` takes `links` and then shows the portal's top bar (`SiteBar`, now exported) instead of the
  compact header, so the map and the portal share one header. `SiteLink` has `current` (true, or `"section"` for a
  page inside it) and an optional `onClick`. The portal's own map page uses the same bar.

## [0.9.0] - 2026-12-10

### Fixed

- An animated layer switched off and on again stayed blank when the layers left on had the same time steps (3 km
  temperature beside 3 km wind). The frame player now re-runs whenever a layer is attached (`attach()`), instead
  of waiting for some other change.
- The portal's hero stopped at the content width: a v0.8.0 container rule overrode the full-bleed catalog page.

### Changed

- Faster wind and large grids (a 2 km grid of the lower 48, 6x the pixels of a 5 km one). Wind reads the COG overview nearest
  1024 px across (streaks don't need more), and sampling allocates nothing per frame. Animated rasters read the
  overview that matches what the screen shows and read again in full when you zoom in. Decoded frames are kept
  by a pixel budget, not a count, and the player never reads ahead further than that keeps. On 2000 px deflate
  COGs with overviews, playback went from 13 to about 30 frames a second (software GL) and the heap from 414 MB to
  about 190 MB.
- The portal has a top bar: the site's name, tabs ("Datasets" and your `links`, such as
  `{ label: "Map", href: "./" }`), the update notice and sign-in, on the page's container. The catalog's hero runs
  the full width. Each page has one h1 (the hero, or the dataset's title).
- Data thumbnails fill the card instead of sitting in a frame. Wind (`regolith:wind`) thumbnails show speed from u
  and v in the field's colours; large grids are read from an overview.

### Added

- `"regolith:listed": false` leaves a supporting collection (join boundaries, say) out of dataset lists, counts and
  search; it still loads (docs/catalog-conventions.md). `isListed` is in `/core`.
- `CatalogPortalApp` `links`. `scripts/make-time-catalog.mjs` takes `TIME_CATALOG_WIDTH` (2000 = about 3 km) to
  test performance at that size.

## [0.8.0] - 2026-12-10

### Added

- Data discovery: `DataCatalog` turns a catalog into a searchable
  marketplace with filters and counts (type, category, provider, tag, licence), sort (best match, recently updated,
  name), grid or list, and `DatasetCard`s (image, kind, the publisher's avatar and name, tags, and one line on
  freshness: "Published this week" until updated, then "Updated yesterday"). The publisher is the STAC `contacts`
  entry with role `publisher`; publish and update times are `created` and `updated` (docs/catalog-conventions.md). `CatalogHero` is
  its search band, `FacetGroup` one filter. All read plain STAC fields; the logic is in `/core` as `discover`,
  `facetOptions`, `datasetFacts`, `freshnessLabel`, `agoLabel`. Cards keep the publisher and the freshness line in a
  footer, and the access badge on the image. On phones the filters open in a dialog.
- Collections a user can't open are hidden everywhere: `PortolanProvider` drops them (and sub-catalogs left empty)
  before any component renders, so they get no card, filter count, search hit, layer or item page. A link to one
  shows "Dataset not found", the same as a missing id. `AccessBadge` shows only "Restricted", to users who may open
  it; the "No access" state, the locked item page and its sign-in prompt are gone. `pruneCatalog` is in `/core`.
  Servers should still keep restricted collections out of the catalog JSON they send.
- Item page redesign: kind pill and category, the title, a byline (publisher's avatar and name, freshness) and the
  main action, with the image beside them; Details (source, published, updated, coverage, format, size, licence),
  Tags and "Use in your GIS" as side cards. Its copy buttons are icons with a label and a tooltip. In the portal
  the header, hero, catalog and item page share one container, and "All datasets" sits above the item.
- List view: the publisher and freshness are a line under the tags, with no side panel.
- Feedback and states: `ProgressBar`, `Spinner`, `Avatar`/`AvatarGroup`, `ToastProvider`/`useToast`,
  `ConfirmDialog`, `TextField`/`InputMessage`, `ActionButton`, `Chip`, `Skeleton`, `EmptyState`.
- `pnpm smoke` takes `SMOKE_ONLY=<story id prefixes>` to check some stories only.
- `pnpm align` measures optical alignment over Storybook: icons against the middle of the capitals beside them,
  labels against the centre of their pill, button or avatar, equal heights in a row, and avatar overlaps (0.75 px
  tolerance). Icons beside text now sit in a cap-height box and labels are trimmed to their capitals (CSS `text-box`),
  so they centre exactly in any font. Notices and toasts centre their icon and close button on the whole title and
  message block, and the check measures them that way.
- Storybook: "Data discovery" and "Feedback and states", on an in-memory sample catalog that needs no network.

### Changed

- `CatalogPortalApp` opens on the new marketplace instead of the plain gallery. `CollectionGallery` is unchanged and
  still exported.

## [0.7.0] - 2026-12-10

### Added

- `regolith:wind` `style: "overlay"`: white streaks alone, with no coloured field and no legend ramp, so wind can be its
  own layer drawn over any other (temperature, or gusts published as an ordinary `regolith:animate` collection). The
  `color` band is ignored and never fetched. The synthetic time catalog now has wind as an overlay and gusts as their
  own layer, and the new `WindOverGusts` story shows both.

## [0.6.3] - 2026-12-10

### Changed

- Layers panel: switching a layer on or off no longer moves it in the list (with `layerChoices`, every choice keeps
  its place, and a layer switched on is drawn where its row is). Off layers stay in the list, greyed, and can be
  dragged too.
- Layers panel: ⋯ opens a menu (Zoom to, Rename, Opacity, Remove from map) instead of showing the opacity slider at
  once. Opacity shows the slider under the row. Rename names the layer for this session, in the Layers panel and the
  legend. New on the context: `setVisibleOrder`, `layerOrder`/`setLayerOrder`, `layerTitles`/`setLayerTitle`, `titleOf`.

## [0.6.2] - 2026-12-10

### Changed

- Wind looks clearer on the live map: the coloured gust field is drawn at 60% so a layer underneath (temperature, say)
  still shows, and the streaks are wider (2.2 px), brighter and have a stronger shadow, so they read over orange and red
  gusts. The layer's opacity slider still scales both.

## [0.6.1] - 2026-12-10

### Fixed

- Popups now agree with the time slider (#41). The "over time" list highlights the step the map shows: for a daily
  table under an hourly slider, the day that contains the slider's time in the viewer's time zone, where it used to
  pick the nearest midnight UTC (often the next day). The popup's values, and the hover readout's, follow the slider
  while open instead of staying at the time they were opened. Picking a day in the list goes to the middle of that day,
  not its midnight UTC (the evening before, in the Americas). The current row scrolls into view as the slider plays.
- The "over time" chart's values no longer clip at the popup's edge (#40): the unit sits once in the caption, and
  values keep the width they need while the bars share what is left.

## [0.6.0] - 2026-12-10

### Added

- Animated wind. A collection with `"regolith:wind"` names the u and v bands of its items (asset keys, or bands of one
  multi-band COG per step) and, optionally, a band to colour by, such as gusts. `CollectionLayer` draws it with the new
  `WindLayer`: white streaks carried by the wind over a field coloured by gusts (or wind speed), or coloured streaks
  alone with `"style": "streaks"`. Steps blend into each other as the time slider plays, and the streaks keep flowing
  while it is paused. Phones get fewer particles at 30 frames a second; with reduced motion the streaks are drawn once
  and stay still. Units are read per band (m/s, kt, mph, km/h). See
  [docs/catalog-conventions.md](docs/catalog-conventions.md#regolithwind).
- The `turbo` colour ramp (the default for wind speed).
- `pnpm time-catalog` also writes a synthetic hourly wind collection, and Storybook has a "Wind flow" story.

### Changed

- Internal: `AnimatedRasterLayer` and `WindLayer` share one frame player (`useFramePlayer`): decode two at a time,
  newest wish first, drop steps the slider has left.

## [0.5.2] - 2026-12-10

### Fixed

- On phones, `Shell`'s bottom strip could shrink to zero height when the shell sits in a fixed-height parent, hiding
  what it holds (a time slider, a table). It now takes its content's height when the layout stacks. Found by running
  `pnpm smoke` over every story (axe flagged the collapsed strip as an unreachable scroll area); the other 95 checks
  passed.

## [0.5.1] - 2026-12-10

### Security

- Links built from catalog metadata (downloads, providers, README and source links, the STAC JSON link) are only
  clickable for http(s), mailto, s3/gs and relative URLs. A `javascript:` or `data:` href from a catalog now shows as
  plain text instead of a link that could run script under React 18. `safeHref()` is exported for your own links.
- Dependabot opens weekly update PRs for npm packages and GitHub Actions, and CI runs `pnpm audit` on the runtime
  dependencies.

### Changed

- [docs/catalog-conventions.md](docs/catalog-conventions.md) lists every catalog field the library reads beyond plain
  STAC, in one place. The README links to it.
- `pnpm time-catalog` builds a synthetic dated catalog for the time stories.
- Internal: one set of media-query helpers; `itemJsonUrl`, `collectionHasGeometry` and `ZOOM_FADE` are no longer
  exported from their modules (they were never part of the public entry points).

## [0.5.0] - 2026-12-09

### Changed

- Changing the time by hand pauses playback: dragging or clicking the slider, picking a time in a popup's chart, or a
  layer's own time. `setTime(time)` now pauses by default; the player and other automatic steps pass
  `{ keepPlaying: true }`.
- `LayerList` rows are simpler: a grip on the left to drag a layer up or down (or focus it and use the arrow keys), the
  title, and the opacity slider moved behind a "⋯" options button.
- `FeatureInfo` has its own close button in the app's style (MapLibre's is gone). On phones it docks as a sheet along
  the bottom of the map with larger text, and it and the action panels close each other so only one sheet is open.
  Values stay on one line, with their unit.
- `FeatureTimeline` labels times the way the slider does ("Wed 10, 3 PM").
- The map's attribution starts collapsed; the "i" button opens it. `Map`'s `controls.attributionOpen` keeps the old
  behaviour.

### Added

- Column titles: a `title` on a `table:columns` entry labels the column in popups, "... over time" and the legend
  (falls back to the name). `columnLabel()` is exported.
- `regolith:join` takes `label`, the tile property that names a feature. The popup uses it as its heading, with the
  collection title under it, and doesn't list the label or the join key as rows.

## [0.4.4] - 2026-12-09

### Fixed

- Slider ticks keep one rhythm: a partial first or last day is labelled only when every day is (it once read
  "Tue 8 · Wed 9 · Fri 11 · ..."), and an end label pushed in from the track's edge by more than a third of the spacing
  is left out instead of looking like a short gap.

## [0.4.3] - 2026-12-09

### Fixed

- The app no longer fails on phones while the animation plays or the slider is scrubbed. `UrlStateSync` called
  `history.replaceState` on every time step, and Safari throws after 100 calls in 10 seconds ("Attempt to use
  history.replaceState() more than 100 times per 10 seconds"), which took down the page. The URL is now written at
  most once a second, only when it changes, and a refused write is ignored. `CatalogPortalApp`'s `pushState` is guarded
  the same way.

## [0.4.2] - 2026-12-09

### Fixed

- The time slider's track is laid out by time, not by step: a day is as wide when its data is 6-hourly as when it is
  hourly, so ticks stay evenly spaced on series that coarsen later (NOAA's blend). Dragging snaps to the nearest step;
  arrow keys, Page Up/Down, Home and End still move by step.
- Day ticks are only treated as partial when the day has clearly fewer hours than a typical one, not whenever a narrow
  phone slider makes the day narrower than its label (which dropped nearly every label).

### Added

- `timePositions(times)`; `fitTicks` and `TimeTicks` take step positions (0 to 1) in place of a step count.
- Items load from a collection's stac-geoparquet mirror in one request when it has one (Portolan's `collection-mirror`
  asset, key `geoparquet-items`, or an older `rel: "items"` Parquet link), instead of one request per item JSON. Asset
  hrefs resolve against each item's own JSON location (its `item` link). Falls back to the item JSONs when the mirror is
  missing or unreadable. `itemsMirrorUrl`, `loadItemsFromMirror` in the core.

## [0.4.1] - 2026-12-09

### Fixed

- Phones no longer run out of memory on a long animation: decoded frames are capped (16 on touch devices, 40
  elsewhere, `AnimatedRasterGL.maxFrames`) instead of keeping every step, and a lost WebGL context is rebuilt from the
  frames in memory instead of leaving the layer blank. The likely cause of the app going blank while scrubbing on mobile.
- The map starts its data layers as soon as the basemap style is in, instead of after every basemap tile has loaded,
  and shows "Loading map" until then. The first frame no longer waits behind a grey map.
- An hourly slider no longer mixes in daily dates: `mergeTimeLists` leaves date-only lists out when finer steps exist
  (a date stored as midnight UTC read as the evening before in the Americas, giving "Mon 7" before the data and uneven
  ticks). Daily data shows the viewer's calendar day for the hour on the slider (`stepIndexAt` takes a time zone).

## [0.4.0] - 2026-12-09

### Added

- `"regolith:viewer"` on a root catalog sets how the stock explorer opens, with no code: `visible` (layers on at load),
  `layers` (what the Layers panel can switch on), `tools` (which panels, in order; leave out `catalog` to drop the Data
  panel), `header` (`export` / `share` buttons) and `bookmarks`. Read by `viewerConfig` in the core; malformed values are
  dropped. `PortolanProvider` uses `visible` when `initialVisible` isn't given; URL state still wins.
- `CatalogExplorerApp` props `tools`, `headerActions` and `layerChoices` (props win over the catalog). With five tools
  or fewer, phones show them all as tabs without a More menu.
- `LayerList` `choices`: layers on the map get an on/off switch (in place of hide and remove), followed by the other
  choices switched off.

- `MapLoading`: a small "Loading map data…" pill over the map while tiles or animation frames are still loading (after
  400 ms, so quick loads never flash it). `CatalogExplorerApp` shows it. Layers report work through `setLayerLoading`.
- `ErrorBoundary`, exported for apps.

### Fixed

- An error in one map layer no longer blanks the whole app: each layer in `CatalogLayers` sits in its own error
  boundary (the layer hides, notes why in the layer list, and retries at the next time step), and every template has an
  app-level boundary with a "Try again" button instead of a white page.
- Scrubbing the slider no longer queues a decode for every step passed: animation frames decode two at a time, newest
  first, and steps the slider has left are dropped before they start. This bounds memory on phones.
- Slider ticks keep an even rhythm on narrow screens (every day, else every 2nd, 3rd...) instead of greedy gaps like
  "Thu 10" then "Tue 15", and a short first or last day is labelled at the edge when there is room.

### Changed

- `PortolanProvider` `initialVisible` now defaults to the catalog's choice instead of `[]`. Pass `[]` to start empty.

## [0.3.2] - 2026-12-09

### Fixed

- Times are read one way everywhere: `toInstant` turns every time that enters the library (item `datetime` /
  `start_datetime` / `end_datetime`, joined table columns, `TimeSlider` `times`, URL state, `setTime`) into one
  canonical UTC ISO string. It accepts ISO 8601 with or without milliseconds, seconds, offset or separators, date-only
  values, and epoch numbers in seconds, ms, µs or ns. Strings without an offset are UTC, never the viewer's local time.
  This replaces the narrow key fix in 0.3.1, so any producer's spelling matches.
- Time slider labels use one form everywhere: "Wed 10" for days and "Wed 10, 3 PM" for hours, adding the month only
  when the steps span more than a month and the year only when it isn't this year. "Today", "Tomorrow" and "Dec 15"
  styles are gone.
- Tick labels no longer overlap: each day's label is centred on its hours, a partial day too short for its label is
  skipped, and labels are thinned to fit the slider's measured width.
- Generated thumbnails no longer flash the placeholder when a card mounts again: a finished render is read
  synchronously (`peekThumbnail`), so `CollectionThumbnail` paints the image in its first frame.

### Added

- Core helpers `toInstant`, `instantMs`, `canonicalTimes`, `stepDay`, `needsMonth`, `fitTicks`, `peekThumbnail`;
  `TimeTicks` component.

## [0.3.1] - 2026-12-09

### Fixed

- `AnimatedRasterLayer` drew nothing when item datetimes had no milliseconds ("2026-12-08T19:00:00Z"): frames are now
  keyed by the same normalised time as the slider.
- Auto thumbnails for fine vector data (tracts, blocks, buildings) were blank when the archive has no tiles at the zoom
  that fits the whole extent: they now show a crop at the archive's first zoom.

## [0.3.0] - 2026-12-09

Feedback on the live weather map, all generic.

### Added

- `AnimatedRasterLayer`: a series of single-band COGs drawn as a smooth loop, blended on the GPU between steps, for
  collections marked `regolith:animate`. `CollectionLayer` picks it automatically and falls back to `TimeSeriesLayer`.
- `regolith:zoom` (`{ min, max }`) on any collection limits its zoom range; animated layers fade out below `max`.
- `CatalogTimeSlider` plays on its own while an animated collection is in view; the provider shares `playing` and
  `playInterval`.
- Thumbnails drawn from the data for collections without one (`autoThumbnail`, `CollectionThumbnail`), used by
  `CollectionGallery` and `CatalogBrowser`.
- Time helpers `shortTime`, `shortDay`, `shortHour`, `timeTicks`, `timeScale`, `stepIndexAt`.

### Changed

- `TimeSlider` and `PeriodTimeSlider` are redesigned: a round play button and the slider with short labels ("Today
  3 PM", "Tue", "Dec 15") and day ticks under it. Previous/Next buttons and the "n of m" count are gone (arrow keys
  step), the label is the slider's accessible name only, hours show in the viewer's time zone (`timeZone` to change),
  and the default play speed is 700 ms a step.
- Phones: `Shell` keeps the map full height; `ActionPanels` shows the first `primary` tools (default 4) as a tab bar with
  labels and the rest under "More", opens panels as a sheet over the map and starts closed; header actions become icons;
  coordinates, zoom buttons and the scale bar are hidden. `CatalogExplorerApp` puts Data, Legend and Layers first.
- A daily table or item series shown under an hourly slider follows the day that contains the hour, and joined colours
  are only rewritten when that day changes.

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
  data to desktop GIS.
- App templates: Explorer, Data viewer, Time viewer, Dashboard and Catalog
  portal.
- Provider-neutral sign-in (`AuthProvider`, `SignedIn`, `SignedOut`, `Can`,
  `UserMenu`, `AccessBadge`, `useAuthFetch`) and a Clerk adapter in the
  `./clerk` entry.
