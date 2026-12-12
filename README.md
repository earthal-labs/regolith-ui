# regolith-ui

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/regolith-ui-logo-dark.svg" />
  <img src="docs/brand/regolith-ui-logo.svg" alt="" width="280" />
</picture>

React components that turn a [Portolan](https://github.com/portolan-sdi/portolan-spec) catalog URL into a working map,
data catalog and portal.

Layers drawn straight from PMTiles, COG and GeoParquet files, legends, time sliders, item pages, tables, charts and
downloads all come from the catalog's own STAC metadata, so the same components work on any Portolan catalog without
per-dataset code. It is the map layer of [Regolith](https://www.earthallabs.com/regolith), Earthal Labs' serverless GIS,
and it is meant for anyone who publishes a Portolan catalog.

**[Open the gallery](https://earthal-labs.github.io/regolith-ui/)**: every component live, with its props, a playground
and a getting-started guide.

## Status

Pre-release (v0): the API may change before 1.0. Not on npm yet: install a release tag from git. Changes are in
[CHANGELOG.md](CHANGELOG.md).

## Use

```json
{
  "dependencies": {
    "@earthal-labs/regolith-ui": "git+https://github.com/earthal-labs/regolith-ui.git#v0.61.0",
    "maplibre-gl": "^6",
    "react": "^19",
    "react-dom": "^19"
  },
  "pnpm": { "onlyBuiltDependencies": ["@earthal-labs/regolith-ui"] }
}
```

```tsx
import { CatalogExplorerApp } from "@earthal-labs/regolith-ui";
import "@earthal-labs/regolith-ui/style.css";

export const App = () => <CatalogExplorerApp catalogUrl="https://example.org/catalog.json" />;
```

MapLibre 6 needs its worker's address under a bundler, and a Content Security Policy needs two allowances: both are in
the gallery's [Getting started](https://earthal-labs.github.io/regolith-ui/?path=/docs/getting-started--docs), with
composing your own app, theming and the limits of v0.

## What's in it

| Group          | What                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Components** | Buttons, inputs, feedback, overlays, navigation and data display: the base every other part is built from                   |
| **Layout**     | `Stack` and `Group`, panels, page headers, and the frames of a map app                                                      |
| **Map**        | The map and its layers, legends, time sliders, animated and wind layers, map tools, compare and point forecast              |
| **Data**       | Attribute tables, filters, search, charts and summary figures from a collection's GeoParquet; item pages                    |
| **Catalog**    | A searchable data catalog with facets, dataset cards and a hero                                                             |
| **Portal**     | Sign-in with any provider, members, roles, groups, sharing and the site's own pages, over a `PortalAdapter`                 |
| **Web maps**   | Saved arrangements of catalog layers: a map viewer that opens, edits and saves them                                         |
| **Templates**  | Whole apps from one catalog URL: explorer, portal, data viewer, time viewer, dashboard, story map, embed                    |
| **Theming**    | `--rgl-*` design tokens, ready-made themes (`/themes/space-agency.css`, `glass.css`, `federal.css`) and typed theme objects |

Everything is exported from `@earthal-labs/regolith-ui`, grouped the same way in [`src/index.ts`](src/index.ts). The
headless helpers (catalog loading, styles, legends, filters, time, the portal's rules) are also in `/core`, with no React.

Reference:

- [Component reference](docs/reference.md): every component and hook, one line each, with a link to its gallery page
  (also in the gallery as **Reference**).
- [Catalog conventions](docs/catalog-conventions.md): every `regolith:` field the library reads beyond plain STAC.
- [Portal API](docs/portal-api.md) and [web map API](docs/webmap-api.md): the REST routes `createHttpPortal` and
  `createHttpWebMaps` speak, and the rules a backend must keep.
- [SECURITY.md](SECURITY.md): reporting a vulnerability, and what the components send to outside services and keep in
  the browser.

## Develop

| Command                  | What it does                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| `pnpm install`           | Install dependencies (also builds `dist/` through `prepare`)                                   |
| `pnpm dev`               | The gallery at http://localhost:6006, against the public reference catalog                     |
| `pnpm check`             | Typecheck, lint, format check, unit tests, build and size budget: what CI runs                 |
| `pnpm format`            | Format everything with Prettier                                                                |
| `pnpm build-gallery`     | Build the gallery with its demo catalogs beside it (`pnpm build-gallery <portolan-reference>`) |
| `pnpm smoke`             | Every story at desktop and phone widths: no errors, axe WCAG 2.2 AA, screenshots               |
| `pnpm layout`            | Every story at 320 to 1280 px: sideways scroll, stray scrollbars, layout shift, tap targets    |
| `pnpm align`             | Icons and labels on their optical middle, within 0.75 px                                       |
| `pnpm check:git-install` | Install the current commit from git as a consumer would                                        |
| `pnpm reference`         | Rewrite the component reference from `src/index.ts` and the doc comments                       |

The browser checks run against a built gallery: build it, serve it with `node scripts/serve-static.mjs storybook-static 6006`,
then run them (`SMOKE_ONLY=components-buttons,map` and the like pick stories). They need Playwright with Chromium.
`pnpm build-gallery` takes a local copy of the Portolan reference catalog (`examples/catalog/portolan-reference` in the
spec's repository) and writes a made-up dated weather catalog beside it, so every story works offline.

Code is in `src/ui` (the base components), `src/layout`, `src/catalog` (headless: loading, render paths, styles, time,
joins), `src/context` (the shared state), `src/components` (map and layers), `src/tools`, `src/data`, `src/discovery`,
`src/portal`, `src/webmap`, `src/auth` and `src/templates`. Gallery stories mirror that under `stories/`.

Every exported component and every prop has a doc comment (`src/docs.test.ts` fails on one without): the gallery's
props tables and editors' hover text come from them. Add or change one, then run `pnpm reference`; the tests fail
while the reference is out of date.

`pnpm size` holds the library's own code (minified and gzipped) in four small apps to a budget: one `Button` about 2 kB,
a map with catalog layers about 62 kB, the explorer template about 112 kB. Bundlers drop unused components, and the
GeoParquet reader and COG decoder load only when first needed.

## Releasing

A release is a pull request that bumps `version` in `package.json` (and the tag in the install example above) and adds
its `## [X.Y.Z] - YYYY-MM-DD` section to [CHANGELOG.md](CHANGELOG.md); `pnpm check` fails without it. Once it merges and
CI passes on `main`, the Release workflow tags the commit `vX.Y.Z` and publishes a GitHub release with that section as
its notes. Nobody tags by hand.

With the repository variable `NPM_PUBLISH=true`, the workflow also publishes to npm with provenance. The first publish
needs, once: the `earthal-labs` organization on npmjs.com, a publish token saved as the secret `NPM_TOKEN`, and a manual
run of **Release** with the latest tag. Then add a trusted publisher on npm (GitHub Actions, this repository,
`release.yml`) and delete the token.

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
