# Basemaps

Every map in an app reads one basemap setting: the organization's own basemaps, the one maps open on, and whether the
free public basemaps are offered too. The basemap list (`BasemapGallery`) shows exactly that list.

## Where the setting comes from

The first that sets a field wins:

1. Organization > Site > Maps (Defaults and basemaps), for apps with a portal (administrators only).
2. The app's `basemapSettings` prop.
3. The catalog's `"regolith:viewer".basemaps`, for a site with no backend ([catalog-conventions.md](catalog-conventions.md#regolithviewer)).

With nothing set, maps open on the public light basemap, as before.

## A basemap

```json
{ "id": "city", "title": "City", "url": "https://tiles.city.example/city.pmtiles", "flavor": "dark" }
```

- `url`: `https://` or a path on the site. Three kinds, told apart by the address (or set `kind`):
  - a `.pmtiles` file of the standard open basemap schema, drawn in one of five looks (`flavor`: `light`, `dark`,
    `white`, `grayscale`, `black`), with labels in the interface language;
  - a MapLibre style (`.json`);
  - raster tiles: an XYZ template (`{z}/{x}/{y}`) or a WMTS address in Web Mercator (`{TileMatrix}/{TileCol}/{TileRow}`).
- `attribution`: credit shown on the map for tiles and `.pmtiles` files.
- `glyphs`, `sprite`: fonts and icons for a `.pmtiles` basemap. Without them, labels load from the public assets while
  online basemaps are allowed, and the map has no labels when they are not.

The Portolan browser's list works as is: `{ "title", "url" }` or `{ "title", "raster": true, "tiles": [...] }`, with the
id made from the title.

## Online basemaps off

`allowOnline: false` hides the public basemaps, and a guard on every map answers any basemap request (style, tiles,
fonts, icons) to another host with an empty response. Requests may go to the site itself, the catalog's host and the
hosts of the organization's own basemaps. A listed style may keep its tiles, fonts and icons on other hosts: the map
reads the style first and allows the hosts it names (and the tiles of any TileJSON it points to), so the style draws in
full. Data layers are not affected.

## In code

The templates set it up. Outside them:

```tsx
<PortolanProvider catalogUrl="/catalog.json">
  <BasemapProvider settings={{ basemaps: [{ id: "city", title: "City", url: "/city.pmtiles" }], allowOnline: false }}>
    <Map />
    <BasemapGallery />
  </BasemapProvider>
</PortolanProvider>
```

`useBasemaps()` gives the list, the default and the guard. `BasemapsFields` is the editor used on Organization > Site,
and `BasemapPreview` draws one basemap on its own.
