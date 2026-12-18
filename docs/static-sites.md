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
| `banner` | A notice under the site bar; on unless `"enabled": false`, inside `starts` and `ends` when given                             |
| `map`    | Where maps open (`bbox`), units, and basemaps (or use `"regolith:viewer".basemaps`, see [basemaps.md](basemaps.md))          |

Catalog text is untrusted: unknown fields and wrong types are dropped, links go through `safeHref`, and pictures must
be https, a path on the site, or a small `data:` image.

## Hosting

The host must follow Portolan's server rules for range reads (byte ranges, CORS for the site's origin): see the
Portolan spec's Data Storage section. `regolith-check-catalog <catalog URL>` tests a published catalog against them.
