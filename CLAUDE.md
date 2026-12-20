# regolith-ui

Generic React components for [Portolan](https://github.com/portolan-sdi/portolan-spec) catalogs. Apache-2.0. Setup and commands are in
[README.md](README.md), the component list in the gallery; history is in [CHANGELOG.md](CHANGELOG.md). Every catalog field the
library reads beyond plain STAC (`regolith:join`, `regolith:viewer`, ...) is in
[docs/catalog-conventions.md](docs/catalog-conventions.md): add a new one there, in the same change, and agree it with the
repository that writes it.

## Scope and boundaries

| Repository                  | Owns                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `earthal-labs/regolith-ui`  | Generic Portolan React components, templates and the headless core. Test: would anyone with a Portolan catalog want it?   |
| `earthal-labs/regolith`     | The one-click AWS deploy: CDK stack, ingest, auth enforcement (private bucket, CloudFront signed cookies), the viewer app |
| Weather / energy apps       | App-specific features. Separate repositories that install regolith-ui; none of their code lives here                      |
| `earthal-labs/earthal-labs` | The marketing site                                                                                                        |

A need from another repository arrives as a GitHub issue here. Fix it here, release a version, and the other repository pins
the tag. Never copy library code into another repository, and never put app-specific code in this one.

## Conventions (shared with `earthal-labs/regolith`)

- Node 22 (`.nvmrc`), pnpm pinned by `packageManager`, LF line endings, Prettier (`printWidth` 160), ESLint flat config.
- Styles live in `src/styles/<area>.css` (tokens first), imported in order by `src/styles.css`. A component's rules go in
  its area's file, never in another component's.
- `pnpm check` (typecheck, lint, format check, tests, build) is the single "is it OK?" command, and the CI job `check` runs it.
  The CI jobs `browser` run `pnpm smoke` and `pnpm layout` on the template stories against the built gallery; they are
  not required to merge, so look at them before you do.
- Work on a branch and open a pull request; `main` is the only long-lived branch. Delete a branch once its PR has merged.
  `main` requires the `check` job; a thread may merge (or set auto-merge on) its own PR once that passes.
- Releases: bump `version` and add its CHANGELOG section in the PR; after merge, the Release workflow tags the commit `vX.Y.Z` once
  CI is green (never tag by hand). Consumers install the tag from git, so the `prepare` script must build from a fresh clone;
  `pnpm check:git-install` proves it.

## Rules that have already cost us something

- **Never hand-make a copy of a base component.** Compound components, templates and gallery stories use the library's
  own `Button`, `IconButton`, `TextField`, `Select`, `Checkbox`, `RadioGroup`, `Slider`, `SwatchPicker`, `Chip`, `Card`,
  `PanelBox`, `Pagination` and so on. If one lacks something, add it to the base component. About 110 hand-made buttons
  and a dozen private selects and pickers shipped before v0.57.0; `src/base-components.test.ts` now fails on raw
  controls and copied base class names outside `src/ui` and `src/layout`.
- Exported components need declarations that don't point into `node_modules`: give an export an explicit return type when its
  file doesn't import from `react` (issue #7).
- MapLibre 6 needs `setWorkerUrl` under bundlers. The browser COG plugin only draws EPSG:3857.
- Auth components only decide what to show; they never protect data. Enforcement belongs in the deploy.
- Design: no left-edge accent bars anywhere (active items use a light fill), simple low-text layouts, centred button content.
  Follow the conventions of established web GIS design systems; name no products in the repository.
- Never write browser history per frame or per time step: Safari throws after 100 `replaceState` calls in 10 seconds and
  the app went blank on phones (v0.4.3). Throttle anything that follows playback.
- Catalog text is untrusted: render it as text, and put catalog URLs in links only through `safeHref`.
- Phones have room for one sheet: a new sheet sends `PHONE_SHEET_EVENT` (`src/ui/phoneSheet.ts`) so the others close.
  Media queries go through `src/ui/media.ts`, whose 720 px breakpoint matches the stylesheet.
- Every new piece is keyboard-operable and passes `pnpm smoke` (axe WCAG 2.2 AA) at desktop and mobile widths.
- **Lay out by start and end, never left and right.** Arabic reads right to left and the layout mirrors only where the
  stylesheet uses logical properties (`margin-inline-start`, `inset-inline-end`, `text-align: start`). `src/rtl.test.ts`
  fails on a physical side without an `rtl: <reason>` comment. What shows a measurement (time sliders, colour ramps,
  the compare divider, coordinates) stays left to right with `direction: ltr`; an arrow that means back or next takes
  the class `rgl-mirror`. Check a visual change with `SMOKE_LANGUAGE=ar` too.
- Interface text goes in `src/i18n/messages.ts` and every pack in `src/i18n/packs` ([docs/translations.md](docs/translations.md)).
- **Style through tokens only.** Colours, corners, shadows and type come from `--rgl-*` tokens (`src/styles/tokens.css`),
  never fixed values, or a theme can't reach them (dialogs once kept the browser's white in a dark theme). A new panel,
  card, menu or overlay uses `background: var(--rgl-raised, var(--rgl-bg))` with `backdrop-filter: var(--rgl-raised-blur, none)`.
  A new token goes in `tokens.css` and `THEME_TOKENS` (`src/theme.test.ts` checks both). Check visual changes in the
  ready-made themes too (`SMOKE_THEME=space-agency`, `glass` and `federal`).
