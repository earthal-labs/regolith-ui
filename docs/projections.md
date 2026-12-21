# Projections

Web maps draw in Web Mercator (EPSG:3857). Data in any other coordinate reference system is projected in the browser,
so a catalog can keep its files in the projection its users work in.

| Data                      | How it draws                                                                  | Detail                                |
| ------------------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| COG in Web Mercator       | Tile by tile, over range requests                                             | Full                                  |
| COG in another projection | One image: an overview about a screen wide (1,024 px), warped to Web Mercator | Less than the file when zoomed far in |
| GeoParquet in another CRS | Coordinates projected to longitude and latitude as the file is read           | Full                                  |
| PMTiles                   | Always Web Mercator                                                           | Full                                  |

For the sharpest maps of large rasters in another projection, publish a Web Mercator COG beside the original as a
`visual` asset (the Portolan spec's advice for web display). The map draws the `visual` asset and the original stays
the download.

## Where the projection comes from

For a COG, from the asset's STAC projection fields, first match wins:

1. `proj:projjson`, the full definition.
2. `proj:code` (or `proj:epsg`) when the library knows it: WGS 84, NAD83 and ETRS89 UTM zones, a set of national and
   regional grids (for example EPSG:2056, 21781, 27700, 2154, 28992, 3006, 31287, 3035, 5070, 3338, 2193, 3577) and
   geographic longitude/latitude (EPSG:4326, 4269, 4258).
3. `proj:wkt2`.

On a collection of items, the fields can sit on each item's `properties` instead and apply to its assets. For
GeoParquet, the `crs` in the file's own `geo` metadata is used; no `crs` means longitude and latitude, as the GeoParquet
spec says.

## When a raster can't be drawn

Two cases leave a COG off the map. Neither stops the download.

| The catalog                                                    | The library                                                                                                 | What people read                                                                      |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Lists none of the fields above                                 | Takes the file for Web Mercator, then reads the file's own header. Not Web Mercator: the raster is left off | "The catalog doesn't list this raster's projection, so it can't be drawn on the map." |
| Lists a `proj:code` the library doesn't know, and nothing else | Leaves the raster off                                                                                       | "This raster is in EPSG:2263, a projection the map doesn't know."                     |

The sentence shows in three places:

- **The dataset page**, as a note where the View button would be.
- **The map**, as a notice over it (`MapProblems`, part of every map template) and in the legend panel and the layer
  list. For a time series, the first step's file speaks for all of them.
- **The catalog check**, as a warning that names the file: `npx regolith-check-catalog <catalog URL>`, or
  `checkCatalog` from `/core`. The catalog grade (`gradeCatalog`, Organization > Status) notes how many rasters list no
  projection under machine-readable metadata.

Reading the header is one small range request for the start of the file, made once per file. A file the browser
can't read that way, or one that records no projection, draws as Web Mercator as before. The check opens the
first 20 rasters that list no projection (`maxRasters`) and counts the rest.

### The fix

List the projection on the asset and publish the catalog again. A code from the list above is enough:

```json
"data": {
  "href": "./relief.tif",
  "type": "image/tiff; application=geotiff; profile=cloud-optimized",
  "roles": ["data"],
  "proj:code": "EPSG:32633"
}
```

For any other system, add the full definition beside the code, as PROJJSON or WKT2:

```json
"data": {
  "href": "./parcels-relief.tif",
  "type": "image/tiff; application=geotiff; profile=cloud-optimized",
  "roles": ["data"],
  "proj:code": "EPSG:2263",
  "proj:wkt2": "PROJCRS[\"NAD83 / New York Long Island (ftUS)\", ...]"
}
```

The fields are the [STAC projection extension](https://github.com/stac-extensions/projection)'s. The tool that wrote
the file reports its code and definition, and most catalog builders fill these fields in when they add a raster. The
other way out is the one above: publish a Web Mercator copy beside the original as a `visual` asset.

## In code

`CollectionLayer` handles all of this. For your own layers:

```tsx
import { WarpedCOGLayer } from "@earthal-labs/regolith-ui";
import { knownCrs } from "@earthal-labs/regolith-ui/core";

<WarpedCOGLayer url="https://example.org/relief.tif" crs={knownCrs("EPSG:32633")!} />;
```

`assetCrs(asset)` picks the definition for a catalog asset; `crsConverter(crs)` gives `forward` (lon/lat to the CRS) and
`inverse`; `warpCog` and `colorWarped` are the warp itself. The projection library loads on first use, so apps that only
draw Web Mercator never download it.
