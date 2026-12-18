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

A COG with none of these that the library can use shows "a projection the map doesn't know" instead of a layer: add
`proj:projjson` or `proj:wkt2` to the asset. For GeoParquet, the `crs` in the file's own `geo` metadata is used; no
`crs` means longitude and latitude, as the GeoParquet spec says.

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
