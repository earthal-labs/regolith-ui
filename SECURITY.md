# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue: use **Report a vulnerability** on this repository's
[Security tab](https://github.com/earthal-labs/regolith-ui/security/advisories/new). Include what you found, how to
reproduce it, and the regolith-ui version.

We'll acknowledge your report, keep you posted while we work on it, fix a confirmed problem in a release and publish an
advisory once the fix is out. We credit reporters who want to be named.

## Supported versions

regolith-ui is pre-1.0. Fixes go into the latest release only; pin the newest tag.

## Scope

In scope: the components, hooks, templates and headless core in this repository, for example a catalog value that runs
script, a link that escapes `safeHref`, or the OIDC helper mishandling tokens. Remember that the auth components only
decide what to show: data a server sends to anyone isn't protected by hiding it in the UI, and that is not a library
vulnerability. A problem in a Regolith stack belongs in [regolith](https://github.com/earthal-labs/regolith/security).

## Outside services and privacy

The components send nothing to Earthal Labs and include no analytics. Out of the box, two kinds of request leave the
page for a third-party service, and each one sees the visitor's IP address:

| Service                                              | Used by                                      | What it sees                     | To change it                                                                   |
| ---------------------------------------------------- | -------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------ |
| [OpenFreeMap](https://openfreemap.org) basemap tiles | `Map`, `BasemapGallery`, the templates       | The area of the map being viewed | `basemap` on `Map`, `options` on `BasemapGallery`, `basemaps` on the templates |
| [Photon](https://photon.komoot.io) place search      | `PlaceSearch` only (no template includes it) | What people type                 | `geocoder` on `PlaceSearch` (self-host Photon or write a `Geocoder`)           |

Everything else a page loads comes from the catalog: its JSON and data files, wherever the catalog's links point.

What the components keep in the browser: sign-in tokens from `useOidcAdapter` (`/oidc`) in the tab's session storage (never
localStorage or a cookie), and in localStorage a cache of drawn thumbnails (about 1.5 MB at most), the portal's name, icon
and home page title, which site banner a person closed, and `Bookmarks` views when that tool is given a `storageKey`.

Security notes for apps built on the library:

- **Catalog text is untrusted.** Titles, descriptions and properties render as text, and links only through `safeHref`,
  which drops schemes other than web, mail and cloud storage addresses.
- **Auth components only decide what to show.** They never protect data; the server that serves the catalog must
  enforce access.
- Under a Content-Security-Policy, the COG decoder needs `'wasm-unsafe-eval'` in `script-src` and `blob:` in
  `worker-src`.
