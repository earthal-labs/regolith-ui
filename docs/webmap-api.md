# Web map API

A web map is a saved arrangement of catalog layers: which collections, in what order, their names, opacity and
symbology, the view and the basemap. It is a small JSON document that points at collections by id; the data stays in
the catalog. regolith-ui saves and lists maps through one interface, `WebMapAdapter`
([`src/webmap/adapter.ts`](../src/webmap/adapter.ts)). Implement it in the browser, or implement the routes below and
use `createHttpWebMaps`.

```tsx
const authFetch = useAuthFetch();
const webMaps = useMemo(() => createHttpWebMaps({ baseUrl: "/api/maps", fetch: authFetch }), [authFetch]);

<CatalogExplorerApp catalogUrl={url} webMaps={webMaps} portal={portal} />; // the map viewer
<CatalogPortalApp catalogUrl={url} webMaps={webMaps} portal={portal} mapViewerHref={(id) => `./?webmap=${encodeURIComponent(id)}`} />;
```

## The document

```json
{
  "version": 1,
  "title": "Heat this week",
  "summary": "Daily highs with county outlines",
  "description": "Plain text.",
  "tags": ["heat"],
  "view": { "center": [-97.74, 30.27], "zoom": 8.5 },
  "basemap": "https://tiles.example.org/styles/positron",
  "layers": [
    { "collection": "boundaries/counties", "visible": false },
    { "collection": "grid/tmax", "title": "Daily high", "opacity": 0.8, "symbology": { "type": "stretch", "min": 10, "max": 45, "colormap": "inferno" } }
  ],
  "bookmarks": [{ "name": "Downtown", "bbox": [-97.76, 30.25, -97.72, 30.29] }],
  "tools": ["layers", "legend"]
}
```

- `layers` are bottom first. `visible` defaults to true, `opacity` to 1, `title` to the collection's title and
  `symbology` to the collection's own (the Symbology panel's JSON, see `regolith:symbology` in
  [catalog-conventions.md](catalog-conventions.md)).
- A layer from outside the catalog carries `url`, the http(s) address of its STAC collection.json (or the catalog.json
  it was picked from), at most 2000 characters. The viewer loads it again when the map opens; it is never listed as
  one of the catalog's datasets. A server that hides layers a reader can't see should keep `url` layers: they point at
  data anyone with the address can already read.
- `view` absent: the map fits its layers. `basemap` is a style URL, `null` for none, absent for the app's default.
- `parseWebMap` reads a document and drops anything malformed; `checkWebMap` also refuses an empty title or a document
  over 256 KB (`MAX_WEBMAP_BYTES`) with a message fit to show. A server should run `checkWebMap` on every save.
- A layer whose collection is gone (or that the viewer can't open) is skipped when the map opens, and the viewer says
  so. Saving drops it.

## Routes

All under one base URL (Regolith uses `/api/maps`). Errors answer `{ "message": "..." }` with a message fit to show.

| Method and path | Body                 | Answer                                                                                      |
| --------------- | -------------------- | ------------------------------------------------------------------------------------------- |
| `GET /`         |                      | `{ "maps": WebMapRecord[] }` (or a bare array): every map the caller may open, newest first |
| `GET /{id}`     |                      | `WebMapRecord`, or 404 when it doesn't exist **or** the caller can't open it                |
| `POST /`        | `{ map }`            | The new `WebMapRecord`. Owned by the caller, shared with nobody                             |
| `PUT /{id}`     | `{ map, revision? }` | The saved record. 409 when `revision` is older than the stored one                          |
| `DELETE /{id}`  |                      | 204                                                                                         |

A `WebMapRecord` is `{ id, map, owner: { id, name?, imageUrl? }, created, updated, revision, canEdit }`. `canEdit` tells
the viewer whether to offer Save or only Save a copy.

## Rules a backend must keep

1. **A map is an item.** Record it with the portal engine when it is created (`engine.addItem(id)`, needs
   `content:create`, private by default) and forget it on delete (`engine.removeItem(id)`). Its sharing then works like
   a dataset's: the Share dialog, groups, featured content and My content all use the same item id.
2. **Nothing private leaks.** `GET /` lists only maps for which `engine.canSeeItem(id)` is true, and `GET /{id}`
   answers 404 for the others, exactly as for a missing map. Anonymous callers see public maps only.
3. **Only the owner (or `content:edit-any`) changes it**: check `engine.canEditItem(id)` on `PUT` and `DELETE`, and set
   `canEdit` from it in every answer. Owner and dates come from the server, never from the body.
4. **A map never leaks a layer.** Before answering, drop from `map.layers` every collection the caller can't see
   (for items the portal records, `engine.canSeeItem(collection)`), so a map shared wider than one of its layers
   doesn't name it. The viewer also skips layers the catalog it received doesn't have, and only tells people who can
   save the map that some are missing.
