# Interface languages

The library's own text (buttons, menus, empty states, screen-reader labels) comes in English, German, French and
Spanish. Catalog text (titles, descriptions) is the catalog's: publish translated copies of it as the Portolan spec
describes, and the language menu offers those too.

## Use

The templates do it for you. One language choice drives both the interface and the catalog: the visitor's pick from
the site bar's menu, else the site's default (Organization > Site > Language), else the app's `language` prop, else
the browser's. A language without a pack shows the interface in English.

Maps follow the same choice: their buttons (zoom, compass, sources) use the interface language, and the basemap's
place names use the catalog's language where the basemap's tiles carry it (`name:de`, `name:fr` ...), else the
basemap's own label.

A catalog published in a language that has no interface pack (the Portolan reference catalog has an Arabic copy, for
one) shows its own text in that language, in its own direction, inside an English interface. Add the language with
`messages` (below) to translate the interface as well.

```tsx
<CatalogPortalApp catalogUrl="/catalog.json" language="auto" interfaceLanguages={["en", "de", "fr"]} />
```

Your own tabs in the site bar (`links`) can carry a label per language; the tab follows the language menu, and a
language without its own label falls back to its base language, then English:

```tsx
<CatalogPortalApp links={[{ label: { en: "About", de: "Über uns", fr: "À propos" }, href: "/about" }]} />
```

Outside a template, wrap your components in `I18nProvider`:

```tsx
<I18nProvider language={navigator.language}>
  <PortolanProvider catalogUrl="/catalog.json">...</PortolanProvider>
</I18nProvider>
```

Without a provider everything is English. German, French and Spanish load on first use, so an app only downloads the
language it shows.

## Change a string, or add a language

Pass `messages`, keyed by language tag. Anything a language leaves out falls back to English.

```tsx
import { englishMessages } from "@earthal-labs/regolith-ui";

<CatalogPortalApp
  catalogUrl="/catalog.json"
  messages={{
    de: { "site.catalog": "Daten" }, // change one German string
    it: { "ui.close": "Chiudi", "legend.label": "Legenda" }, // start Italian
  }}
  languageNames={{ it: "Italiano" }}
/>;
```

`englishMessages` lists every key with its English text; translate that object to add a language. Keys are grouped by
area (`catalog.`, `item.`, `map.`, ...).

## Message syntax

A small subset of ICU MessageFormat, which translation tools already understand:

| Syntax                                         | Meaning                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| `{name}`                                       | A value: a name, or a number formatted for the language                               |
| `{n, plural, one {# layer} other {# layers}}`  | A form chosen by the language's plural rules; `#` is the number                       |
| `{n, plural, =0 {No layers} other {# layers}}` | An exact number's own form                                                            |
| `{name, lower}`                                | A name inside a sentence: lower case, except in German, which keeps nouns capitalised |

Keep every `{placeholder}` of the English text, and an `other` form in every plural.

## Contributing a maintained language

1. Copy `src/i18n/packs/de.ts` to `src/i18n/packs/<tag>.ts` and translate every value.
2. Add the language to `INTERFACE_LANGUAGES` and `PACKS` in `src/i18n/I18n.tsx`, and to `PACKS` in
   `src/i18n/i18n.test.ts`.
3. `pnpm check`. The tests fail on a missing key, an extra key, a lost placeholder or a plural without `other`.

## Adding text to a component

Put the English in `src/i18n/messages.ts`, use it with `const t = useT(); t("area.key")`, and add the translation to
each pack. A test fails on English written straight into a component; text that is not interface text (a file
format's name, a sample in a story) can stay with an `i18n: <reason>` comment on the line or the line above.

Everything is covered, the administrator's screens included. Built-in role names (Viewer, Contributor, Publisher,
Administrator) are translated while they keep their English words; a renamed or custom role shows the name it was given
(`roleWords`).
