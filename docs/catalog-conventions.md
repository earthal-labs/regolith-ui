# Catalog conventions

regolith-ui reads standard STAC and Portolan metadata first. On top of that it understands a few optional fields, all
prefixed `regolith:`, that a catalog can add to say how it should be shown. Every field is optional. A catalog without
them still works, and a reader that doesn't know them ignores them. This page lists every one in one place. The code
that reads each field is named in brackets.

| Field                                                   | Where                 | What it does                                                         |
| ------------------------------------------------------- | --------------------- | -------------------------------------------------------------------- |
| [`regolith:viewer`](#regolithviewer)                    | root `catalog.json`   | How the stock explorer opens: layers, tools, bookmarks, start view   |
| [`regolith:webmaps`](#regolithwebmaps)                  | root `catalog.json`   | Web maps the catalog publishes: layers, styles, view, basemap        |
| [`regolith:join`](#regolithjoin)                        | collection            | Colour fixed boundaries from a table that changes (forecasts, years) |
| [`regolith:animate`](#regolithanimate-and-regolithzoom) | collection            | Play a series of small single-band COGs as a smooth loop             |
| [`regolith:zoom`](#regolithanimate-and-regolithzoom)    | collection            | The zooms a collection draws at, for hand-offs between layers        |
| [`regolith:wind`](#regolithwind)                        | collection            | Draw u and v bands as flowing wind streaks, alone or over gusts      |
| [`regolith:access`](#regolithaccess)                    | collection            | Which signed-in users the app shows the collection to                |
| [`regolith:listed`](#regolithlisted)                    | collection            | Leave a supporting collection out of dataset lists                   |
| [`regolith:symbology`](#regolithsymbology)              | collection            | How a layer is coloured by default: field, classes, stretch, ramp    |
| [`regolith:summary`](#item-page-text)                   | collection            | One or two plain sentences for cards and the top of the item page    |
| [`regolith:terms`](#item-page-text)                     | collection            | Terms of use beyond the licence, in Markdown                         |
| [`regolith:acknowledgements`](#item-page-text)          | collection            | Credits and how to cite the data, in Markdown                        |
| [`title` and `unit`](#column-titles-and-units)          | `table:columns` entry | Readable column labels and units in popups, charts and the legend    |

## Things the library reads from standard metadata

These need no `regolith:` field. They are listed so you know what to publish.

- **Descriptions are Markdown.** A collection's `description` (CommonMark, as STAC says, plus pipe tables) is shown
  through `Markdown`, which builds elements itself and never turns HTML into markup: tags show as typed and links go
  through `safeHref`. Cards use `markdownText`, the words without the marks. [`src/ui/Markdown.tsx`]

- **Time series.** A collection with two or more items at distinct dates is a time series. `CollectionLayer` steps
  through it (PMTiles, Web Mercator COG or small GeoParquet per item), and the explorer shows a time slider for it,
  starting at the latest date. Items whose time range covers a whole day (or month, year) are that period's summary for
  `PeriodTimeSlider`'s "All day" view. Times are read from `datetime`, or `start_datetime`; a time without an offset is
  UTC.
- **Many items, one request.** A collection that publishes Portolan's stac-geoparquet mirror of its items
  (`items.parquet`, asset role `collection-mirror`) has its items read from that one file instead of one JSON per item.
  This matters for animations with hundreds of steps. [`src/catalog/items.ts`]
- **Raster colours.** A single-band data COG is coloured from its band `statistics` (or `render:rescale`), `nodata` and
  `render:colormap_name` (viridis by default; matplotlib names, `_r` reverses), with one range across a time series.
  [`src/catalog/colormap.ts`]
- **Projections.** A COG in Web Mercator draws tile by tile. A COG in another projection is warped to Web Mercator in
  the browser from an overview about a screen wide, so zooming far in shows less detail than the file has. Its
  projection comes from the asset's `proj:projjson`, else a built-in definition for `proj:code` (UTM, national grids,
  common equal-area systems), else `proj:wkt2`. A COG that lists none of them is taken for Web Mercator; when its own
  header says otherwise it is left off the map, and the dataset page, the map and the catalog check say that the
  catalog doesn't list its projection. GeoParquet geometry in another CRS (the file's `geo` metadata) is projected
  back to longitude and latitude. Details and the fix: [projections.md](projections.md). [`src/catalog/crs.ts`,
  `src/catalog/reproject.ts`, `src/catalog/tiffProjection.ts`]
- **Thumbnails.** A `thumbnail` asset is used when there is one. Without it, a thumbnail is drawn from the data when its
  card or row scrolls into view. [`src/catalog/thumbnails.ts`]
- **Animated thumbnails.** An asset with roles `["thumbnail", "animated"]` (a GIF, animated WebP or APNG, e.g. a
  forecast looping through its hours) plays on cards and rows, unless the person prefers reduced motion; then the
  plain `thumbnail` asset shows, so give both. Keep it small (a few hundred KB) and short. [`src/catalog/load.ts`,
  `src/ui/Thumbnail.tsx`]
- **Who published it.** A collection's `contacts` entry (STAC contacts extension) with the role `publisher` is the
  person or team that put it in the catalog: its `name` (or `organization`) and `logo.href` show as the avatar on
  dataset cards and as "Published by" on the item page. The data's source stays in `providers`, shown on the item page
  and offered as a filter, never as the card's byline. [`src/catalog/discovery.ts`]
- **Published and updated.** `created` is when the collection was published, `updated` when it last changed. Cards say
  "Published this week" until there is an update more than an hour after publishing, then "Updated yesterday" (today,
  yesterday, this week, this month, else the year). The item page shows both dates. [`src/catalog/discovery.ts`]
- **Styles.** A `style` asset (MapLibre style JSON) is used for vector data, and `classification:classes` for classified
  rasters. The legend is built from the style actually drawn.

## `regolith:viewer`

On the root catalog.json. It sets how the stock `CatalogExplorerApp` opens (for example a Regolith deploy), with no
code. [`src/catalog/viewer.ts`]

```json
"regolith:viewer": {
  "visible": ["grid/temp_f-hourly", "forecast/counties"],
  "layers": ["grid/temp_f-hourly", "forecast/counties", "forecast/tracts"],
  "tools": ["layers", "legend", "bookmarks"],
  "header": { "export": false, "share": false },
  "bookmarks": [{ "name": "Austin", "bbox": [-97.94, 30.13, -97.56, 30.52] }],
  "view": { "bookmark": "Austin" }
}
```

- `visible`: the collections on at load, in draw order (bottom first).
- `layers`: the collections people can switch on and off in the Layers panel, for apps without the Data panel.
- `tools`: the action-bar panels, in order, from `catalog` (the Data panel), `legend`, `layers`, `details`, `filter`,
  `downloads`, `bookmarks`, `basemap` and `measure`.
- `header`: set `export` (download the map as an image) or `share` (copy a link to this view) to `false` to leave it
  out of the Share tool.
- `bookmarks`: fixed places in the Bookmarks panel, as `[west, south, east, north]`.
- `view`: where maps open. One of `{ "bookmark": "Austin" }` (a bookmark above, by name), `{ "bbox": [...] }` (west,
  south, east, north) or `{ "center": [longitude, latitude], "zoom": 7 }`. Without it maps open on the area of the
  catalog's data: the box around its collections' extents, leaving out any that reach halfway round the world or more
  unless none is smaller. Every map in the app reads it, unless it has its own place (a dataset's extent, a saved
  map's view, a link's view).
- `basemaps`: for a site with no backend, the basemaps people can pick, the one maps open on, and whether public
  basemaps are offered at all. See [basemaps.md](basemaps.md).

```json
"basemaps": {
  "basemaps": [{ "id": "city", "title": "City", "url": "/basemaps/city.pmtiles", "flavor": "light" }],
  "default": "city",
  "allowOnline": false
}
```

- `site`: a site with no backend's settings (name and logo, language, Home, featured datasets, footer, banner, map
  defaults), the same JSON a Regolith deploy keeps on Organization > Site. See [static-sites.md](static-sites.md).

Ids are collection ids. Unknown values are dropped, never thrown. The app's props win over the catalog (`initialVisible`,
`tools`, `layerChoices`, `headerActions`, `bookmarks`, `view`, `basemapSettings`), and a shared link with layers in its URL wins over `visible`.

## `regolith:webmaps`

On the root catalog.json: a list of web map documents, each with an `id` that no collection uses. They are listed beside
the datasets as items of kind "Map", and a map viewer opens one to look at with `?webmap=<id>` (view-only, with Open
in Map for a copy to explore). The document is described in
[webmap-api.md](webmap-api.md). [`src/catalog/webmap.ts`] (`catalogWebMaps`)

```json
"regolith:webmaps": [
  {
    "id": "heat-this-week",
    "title": "Heat this week",
    "summary": "Daily highs with county outlines",
    "layers": [{ "collection": "boundaries/counties", "visible": false }, { "collection": "grid/tmax", "opacity": 0.8 }],
    "view": { "center": [-97.74, 30.27], "zoom": 8.5 },
    "bookmarks": [{ "name": "Downtown", "bbox": [-97.76, 30.25, -97.72, 30.29] }]
  }
]
```

- A catalog without `regolith:webmaps` but with `regolith:viewer` naming layers gets one map from it, id `catalog-map`,
  titled after the catalog. A map viewer (`CatalogExplorerApp` with `webMaps` or `mapViewer`) no longer opens with
  `regolith:viewer`'s layers: it opens a map, or a new one, so publish the map you want people to start from here.
- Maps people save in an app are kept by its backend (see the API), not in the catalog.
- Malformed entries, repeated ids and layers the catalog doesn't have are dropped.

## `regolith:join`

On the collection that holds a table (Parquet, no geometry needed). It colours another collection's vector tiles by a
key, so boundaries never need rebuilding when the numbers change. [`src/catalog/table.ts`]

```json
"regolith:join": {
  "asset": "values",
  "collection": "boundaries/us-counties",
  "on": "GEOID",
  "sourceLayer": "us-counties",
  "timeColumn": "time",
  "label": "NAME",
  "color": { "column": "temp", "stops": [[-10, "#2c7bb6"], [10, "#ffffbf"], [30, "#d7191c"]] }
}
```

| Key           | Required | Meaning                                                                                      |
| ------------- | -------- | -------------------------------------------------------------------------------------------- |
| `asset`       | yes      | The table asset on this collection                                                           |
| `on`          | yes      | The key column in the table                                                                  |
| `collection`  |          | The collection whose PMTiles get coloured. Default this one                                  |
| `featureKey`  |          | The tile property holding the key, when it isn't named like `on`. Same values and type       |
| `sourceLayer` |          | The vector tile layer to colour. Default every layer                                         |
| `timeColumn`  |          | A time column, when the table holds one row per key per time; colours follow the shared time |
| `label`       |          | The tile property that names a feature. Popups use it as their heading                       |
| `columns`     |          | Value columns to read. Default the colour column, or every column without `color`            |
| `color`       |          | `{ column, stops, kind? ("interpolate" or "step"), noData? }`. Default a light-to-dark ramp  |

Only the key, time and value columns are read, once per page. A table of a few hundred thousand rows is fine; tens of
millions is not. In code, pass the same as `join` to `PMTilesLayer` or `CollectionLayer` (`TableJoin`, with `url` and
`key`).

## `regolith:animate` and `regolith:zoom`

[`src/catalog/zoom.ts`]

`"regolith:animate": true` (or `{ "interval": 250 }`, in ms per step) marks a time series of small single-band Web
Mercator COGs, one item per step on one grid. It plays like a weather radar loop: frames are decoded whole, kept on the
GPU and blended between steps, coloured by the same ramp rules as any single-band COG. The time slider starts playing on
its own while one is in view, except with reduced motion.

`"regolith:zoom": { "min": 5.2, "max": 6 }` limits the zooms a collection draws at (`min` inclusive, `max` exclusive).
An animated layer fades out over the last 0.8 of a zoom level below its `max`, so give the finer layer a `min` that much
lower and the two cross-fade.

## `regolith:wind`

On a collection whose items are wind at one time each, on one Web Mercator grid (the same rules as
`regolith:animate`). It names the bands to read; `WindLayer` draws particles carried by the wind, with fading trails,
over a field coloured by gusts or wind speed. [`src/catalog/wind.ts`]

```json
"regolith:wind": {
  "u": { "asset": "data", "band": 1 },
  "v": { "asset": "data", "band": 2 },
  "color": { "asset": "data", "band": 3 }
}
```

| Key        | Required | Meaning                                                                                                                                                                                    |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `u`, `v`   | yes      | Eastward and northward wind. An item asset key (band 1), or `{ asset, band }` with a 1-based band                                                                                          |
| `color`    |          | The band coloured under the streaks, such as gusts. Default: wind speed from `u` and `v`                                                                                                   |
| `rescale`  |          | `[min, max]` for the speed field when there is no `color`. Default 0 to the largest `u` or `v` value                                                                                       |
| `colormap` |          | Ramp for the field, overriding the band's. Default the `color` band's `render:colormap_name`, else `turbo`                                                                                 |
| `style`    |          | `"field"` (default): white streaks over the coloured field. `"streaks"`: streaks coloured by speed alone. `"overlay"`: white streaks alone, to lay over another layer (`color` is ignored) |

- To let people put wind over any dataset, make it its own layer: `"style": "overlay"` on a u/v collection, and gusts
  (if you have them) as a separate single-band collection with `regolith:animate`, like any other animated grid.
- Put the bands in one multi-band COG per step where you can: each asset is fetched once, so that is one request
  per step. uint8 or int16 with `scale` and `offset` keeps memory low on phones.
- Each band's `scale`, `offset`, `nodata`, `unit` and `statistics` are read from its own entry in `bands` (or
  `raster:bands`). For the colour band, `render:colormap_name` and `render:rescale` are read from the band entry
  first, then from the asset (where `render:rescale` is one pair per band).
- `unit` is `m/s` (default), `kt`, `mph` or `km/h`; it sets how fast the streaks move and labels the legend.
- Add `regolith:animate` to have the time slider play on its own, and `regolith:zoom` as for any layer. The streaks keep
  flowing while the time is paused, and blend between steps however far apart they are.

## `regolith:access`

[`src/auth/AuthContext.tsx`]

`"restricted"` (any signed-in user) or `{ "level": "restricted", "roles": ["staff"] }`. Collections without it are
public. A user who may not open a collection never sees it: `PortolanProvider` drops it before any component renders, so
it has no card, filter count, search hit, layer or item page (there is no "No access" state). This only decides what the
app shows. It does not protect anything: keep restricted data private, have the server that serves it check the user (the
Regolith deploy does this with CloudFront signed cookies), and leave restricted collections out of the catalog JSON a
user receives, since the browser can read whatever it downloads.

## `regolith:listed`

[`src/catalog/discovery.ts`] (`isListed`)

`false` leaves a collection out of every list of datasets: the portal's catalog, `CollectionGallery` and
`CatalogBrowser`, with their counts, filters and search. Use it for collections that only support others, such as
the boundaries a `regolith:join` draws its table through. The collection still loads, so joins, layers and direct
links to its page work. Anything else (absent, `true`) is listed. It hides nothing: use `regolith:access` and the
server for that.

```json
{ "id": "boundaries/counties", "regolith:listed": false }
```

## `regolith:symbology`

[`src/catalog/symbology.ts`] (`parseSymbology`, `symbologyOf`)

A collection's default symbology: what the Symbology panel (Layers, ⋯, Symbology) produces, published so every viewer
opens with it. "Copy style" in the panel gives exactly this JSON. Proposed by regolith-ui; the Regolith admin is the
expected writer. A session's choice in the panel wins over it, and Reset goes back to it.

```json
"regolith:symbology": {
  "type": "classified",
  "field": "tmax_f",
  "colormap": "rdylbu",
  "reverse": true,
  "method": "jenks",
  "breaks": [40, 55, 70, 85]
}
```

- `type`: `single` (one `color`), `unique` (`field`, `categories` [{value, color, label?}], `other`), `classified`
  (`field`, `breaks` ascending, optional `colors` one per class, else sampled from `colormap`), `continuous` (`field`,
  `min`, `max`, `colormap`) or, for single-band rasters, `stretch` (`min`, `max`, `colormap`). Rasters also take
  `classified` without a `field`.
- Numbers are stored resolved, so the map draws without reading the data first. `method` (`jenks`, `equal`, `quantile`,
  `stddev`, `manual`) and `stretch` (`minmax`, `percent` with `percent`, `stddev` with `stddevs`, `custom`) only record
  how they were found.
- `colormap` is any name in `COLORMAPS` (STAC `render:colormap_name` names); `reverse` flips it. `size` is a point
  radius or line width in pixels.
- Joined columns (`regolith:join`) can be the `field`. A `field` the data no longer has is ignored (the layer's own
  style shows), as is anything malformed: a bad value never draws a wrong map.
- Wind collections take `wind`: `{ "streaks": "white" | "speed" | "layer", "layer": "<collection id>", "field": false }`.
  `layer` colours each streak by another raster time series at the same time (temperature, say), with that layer's
  own symbology; it is read on its own, so it can be switched off. `field: false` hides the coloured field.
- Multi-band, `visual` and classified (`classification:classes`) rasters keep their own colours.

## Column titles and units

On a `table:columns` entry, next to the STAC table extension's `name`, `type` and `description`:

```json
{ "name": "solar_kwh_kw", "title": "Solar output", "unit": "kWh/kW", "description": "Daily PV yield per kW installed" }
```

`title` labels the column in popups, "… over time" charts and the legend, falling back to `name`. `unit` follows values.
`description` shows as a hint on the label.

## Item page text

The item page's standard sections read these collection fields. The item details editor (`ItemDetailsEditor`, saved
through `PortalAdapter.updateItemDetails`) writes the same ones with `applyItemDetails`.

| Section          | Field                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| Summary          | `regolith:summary`: plain text, up to 300 characters; without it, the description's first sentence |
| Description      | `description`, Markdown                                                                            |
| Terms of use     | `license` (SPDX id, with its `rel: license` link) and `regolith:terms`, Markdown                   |
| Acknowledgements | `regolith:acknowledgements`, Markdown; data sources stay in `providers`                            |
| Tags             | `keywords`                                                                                         |
| Owner            | The portal's sharing owner; without a portal, the `contacts` publisher                             |
| Details          | `created`, `updated`, `extent`, and the files' count and size (read-only)                          |

```json
{
  "regolith:summary": "Hourly air temperature over the lower 48 states, 3 km.",
  "regolith:terms": "Experimental. Not for **safety-critical** decisions.",
  "regolith:acknowledgements": "Contains modified open data from the forecast centre (CC-BY-4.0)."
}
```
