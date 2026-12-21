# Static sites

A Portolan catalog and this library on any static host (GitHub Pages, an S3 bucket, a web server's folder) make a
complete data portal with no backend: Home, a searchable catalog, item pages with tables and charts, and the map.
[`starter/`](../starter) is a ready-to-copy site that does this.

## What works without a backend

Everything that reads the catalog: Home, the catalog and its filters, item pages, the data table, downloads, the map
and its tools, translated catalogs, the interface languages, your own basemaps, rasters in other projections.

What needs a server stays hidden, with no dead buttons: sign-in, groups, sharing, My content, Add Data, saved web maps
and the Organization pages. A full Regolith deploy adds them; nothing in the library is held back for static sites.

## Site settings

What a Regolith deploy keeps on Organization > Site can be set in two places, with the same JSON as the deploy's:

- the template's `site` prop (`CatalogPortalApp`, `CatalogExplorerApp` and the other templates), or
- the root catalog's `"regolith:viewer".site`, so the catalog carries its own look.

The prop wins, key by key. Every field is optional.

```json
"regolith:viewer": {
  "site": {
    "site": { "name": "Open data", "logo": "./logo.svg", "accent": "#1d5fb8", "language": "auto", "languages": ["en", "fr"] },
    "home": { "title": "Open data", "tagline": "Maps and tables, free to use.", "image": "./home.jpg" },
    "items": ["parks", "rivers"],
    "footer": [{ "label": "Privacy", "href": "./privacy.html" }],
    "banner": { "message": "Planned maintenance on Sunday.", "tone": "info" },
    "map": { "bbox": [-10, 35, 30, 60], "units": "metric" }
  }
}
```

| Field    | What it sets                                                                                                                 |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `site`   | The name and logo in the site bar, the tab icon, the accent colour, the language the site opens in and the languages offered |
| `home`   | Home's title, tagline and picture, where the text sits, and whether search and featured datasets show                        |
| `items`  | Featured datasets (collection ids), in order                                                                                 |
| `footer` | Links along the foot of each page                                                                                            |
| `banner` | A notice under the header of every template; on unless `"enabled": false`, inside `starts` and `ends` when given             |
| `map`    | Where maps open (`bbox`), units, and basemaps (or use `"regolith:viewer".basemaps`, see [basemaps.md](basemaps.md))          |

Maps open on the area of your data until you say where: the box around your datasets, leaving out any that reach
round the world unless that is all there is. `site.map.bbox` is one way to say; the templates' `view` prop and the
catalog's `"regolith:viewer".view` also take a centre and zoom, or the name of one of the catalog's bookmarks:

```json
"regolith:viewer": {
  "bookmarks": [{ "name": "Harbour", "bbox": [4.0, 51.85, 4.6, 52.05] }],
  "view": { "bookmark": "Harbour" }
}
```

`"view": { "center": [4.3, 51.95], "zoom": 10 }` and `"view": { "bbox": [4.0, 51.85, 4.6, 52.05] }` work the same way.

Catalog text is untrusted: unknown fields and wrong types are dropped, links go through `safeHref`, and pictures must
be https, a path on the site, or a small `data:` image.

## A map page of its own

The portal opens each dataset on its own map, view-only: the dataset with the tools to look at it (legend, layers,
basemap, filter, measure, details, downloads, share). For one map where people put any of the catalog's layers
together, with the Data panel and the map tools, add a second page that renders `CatalogExplorerApp`. In the starter:

1. Copy `index.html` to `map.html`, and point its script at `/src/map.tsx`.
2. Add `src/map.tsx`. `./setup` brings the stylesheet and MapLibre's worker, which every page needs once:

   ```tsx
   import "./setup";
   import { createRoot } from "react-dom/client";
   import { CatalogExplorerApp } from "@earthal-labs/regolith-ui";
   import { CATALOG_URL, SITE } from "./config";

   createRoot(document.getElementById("root")!).render(<CatalogExplorerApp catalogUrl={CATALOG_URL} site={SITE} portalHref="./" home />);
   ```

3. Build both pages. In `vite.config.ts`: `build: { rolldownOptions: { input: ["index.html", "map.html"] } }`.
4. Tell the portal where the map is, in `src/App.tsx`: `<CatalogPortalApp ... mapHref="./map.html" />`.

Both pages then share one bar: the site's name, Catalog, Map and your `links`. `mapTab={false}` on both leaves the
Map tab out; the map page still works, reached by its address or a link of your own.

With `mapHref`, a dataset's own map has **Open in Map**: the map page opens with that dataset switched on, where the
visitor was looking.

## Hosting

The host must follow Portolan's server rules for range reads (byte ranges, CORS for the site's origin): see the
Portolan spec's Data Storage section. `regolith-check-catalog <catalog URL>` tests a published catalog against them,
and warns about a raster the map can't draw because the catalog doesn't list its projection
([projections](projections.md)).
