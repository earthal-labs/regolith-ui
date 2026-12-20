<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/regolith-ui-logo-dark.svg" />
    <img src="docs/brand/regolith-ui-logo.svg" alt="Regolith-UI" width="300" />
  </picture>
</p>

<p align="center"><strong>React components that turn a Portolan catalog URL into a working map, catalog and portal.</strong></p>

<p align="center">
  <a href="https://earthal-labs.github.io/regolith-ui/">Docs</a> ·
  <a href="https://earthal-labs.github.io/regolith-ui/gallery/">Gallery</a> ·
  <a href="https://earthal-labs.github.io/regolith-ui/demo/">Live demo</a> ·
  <a href="https://earthal-labs.github.io/regolith-ui/reference/">Reference</a> ·
  <a href="https://www.earthallabs.com/regolith-ui">Website</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

Point regolith-ui at a [Portolan](https://github.com/portolan-sdi/portolan-spec) catalog and you get layers drawn
straight from PMTiles, COG and GeoParquet, with legends, time sliders, item pages, tables, charts and downloads, all
driven by the catalog's own STAC metadata. No per-dataset code. It powers [Regolith](https://github.com/earthal-labs/regolith),
Earthal Labs' serverless GIS, and works with any Portolan catalog.

![The same item panel in four ready-made themes.](docs/images/regolith-ui-themes.jpg)

## Why regolith-ui

- **One URL, a whole app.** Templates for an explorer, portal, data viewer, time viewer, dashboard, story map and embed.
- **Or compose your own.** About two hundred components and hooks, from buttons to wind layers, all exported and tree-shakeable.
- **Made for phones too.** Full-screen maps with foldable widgets and sheets on small screens.
- **Accessible.** Keyboard-operable, with axe WCAG 2.2 AA checks on every component at desktop and phone widths.
- **Your look.** `--rgl-*` design tokens and ready-made themes, with the same behaviour in every one.
- **Your language.** The interface in nine languages (English, German, French, Spanish, Portuguese, Chinese, Japanese, Hindi, and Arabic right to left), and catalogs in as many languages as you publish ([docs/translations.md](docs/translations.md)).
- **No backend needed.** A Portolan catalog on any static host is a full data portal; copy [starter/](starter) to begin ([docs/static-sites.md](docs/static-sites.md)).
- **Your projections.** Rasters and GeoParquet in national grids, UTM and other systems draw on the web map ([docs/projections.md](docs/projections.md)).
- **Your basemaps.** Bring your own PMTiles file, style or tile service, and switch the public ones off ([docs/basemaps.md](docs/basemaps.md)).
- **Small.** A map with catalog layers stays under 84 kB gzipped; heavy readers load only when needed.

## Status

Pre-release (v0): the API may change before 1.0. Install a release tag from git until it is on npm.

## Use

```json
{
  "dependencies": {
    "@earthal-labs/regolith-ui": "git+https://github.com/earthal-labs/regolith-ui.git#v0.83.1",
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

Bundler and Content Security Policy setup, composing your own app and theming are in
[Getting started](https://earthal-labs.github.io/regolith-ui/getting-started/). Coding with an AI assistant?
`npx skills add earthal-labs/regolith-ui` teaches it the library ([more](docs/ai.md)).

## What's in it

| Group          | What                                                                     |
| -------------- | ------------------------------------------------------------------------ |
| **Components** | Buttons, inputs, feedback, overlays, navigation and data display         |
| **Map**        | Layers, legends, time sliders, animated and wind layers, tools, compare  |
| **Data**       | Attribute tables, filters, search, charts and item pages from GeoParquet |
| **Catalog**    | A searchable data catalog with facets and dataset cards                  |
| **Portal**     | Sign-in with any provider, members, roles, groups and sharing            |
| **Web maps**   | A map viewer that opens, edits and saves arrangements of layers          |
| **Templates**  | Whole apps from one catalog URL                                          |
| **Theming**    | Design tokens, ready-made themes and typed theme objects                 |

Headless helpers (catalog loading, styles, legends, filters, time) are also in `/core`, with no React. Guides and APIs
are on the [docs site](https://earthal-labs.github.io/regolith-ui/) (sources in [docs/](docs/)); see also
[SECURITY.md](SECURITY.md).

## Develop

```bash
pnpm install    # also builds dist/
pnpm dev        # the gallery at http://localhost:6006
pnpm --dir site install && pnpm --dir site dev   # the docs site, from docs/
pnpm check      # typecheck, lint, format, tests, build and size budget (what CI runs)
```

Browser checks (`pnpm smoke`, `pnpm layout`, `pnpm align`) run against a built gallery (`pnpm build-gallery`, then
`node scripts/serve-static.mjs storybook-static 6006`) and need Playwright with Chromium. CI runs `smoke` and `layout`
on the template stories (its `browser` jobs); run them on what you changed, in another language and theme too. Every
exported component and prop has a doc comment; after changing one, run `pnpm reference`.

## Releasing

A release is a PR that bumps `version` in `package.json` (and the tag in the install example above) and adds its
section to [CHANGELOG.md](CHANGELOG.md). After it merges, the Release workflow tags `vX.Y.Z` and publishes the GitHub
release; with `NPM_PUBLISH=true` it also publishes to npm with provenance (first publish: an `earthal-labs` npm
organization, an `NPM_TOKEN` secret and one manual run of **Release**, then a trusted publisher in its place).

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Built by [Earthal Labs](https://www.earthallabs.com).
