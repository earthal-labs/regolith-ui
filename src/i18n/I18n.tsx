import { createContext, useContext, useEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { english, translate, type Messages, type Translate } from "./core";
import type { MessageValues } from "./format";
import type { MessageKey } from "./messages";

export type { Messages, Translate } from "./core";

/** A language the interface can be shown in. */
export interface InterfaceLanguage {
  /** BCP 47 tag, e.g. `de`. */
  code: string;
  /** The language's name in itself, e.g. `Deutsch`. */
  name: string;
  /** `rtl` for a right-to-left language. */
  dir?: "ltr" | "rtl";
}

/** The languages the library maintains. Others can be added with the `messages` prop (see docs/translations.md). */
export const INTERFACE_LANGUAGES: InterfaceLanguage[] = [
  { code: "en", name: "English" },
  { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
];

const PACKS: Record<string, () => Promise<{ default: Messages }>> = {
  de: () => import("./packs/de"),
  fr: () => import("./packs/fr"),
  es: () => import("./packs/es"),
};

const primary = (tag: string) => tag.toLowerCase().split(/[-_]/)[0] ?? "";

/** The best language for `wanted` among `available` tags: exact, then the same primary language. */
export function matchLanguage(wanted: string | undefined, available: string[]): string | undefined {
  if (!wanted) return undefined;
  const lower = wanted.toLowerCase();
  return available.find((a) => a.toLowerCase() === lower) ?? available.find((a) => primary(a) === primary(lower));
}

interface I18nState {
  /** The interface language in use, e.g. `de`; `en` when nothing else matches. */
  locale: string;
  dir: "ltr" | "rtl";
  t: Translate;
  /** Every interface language on offer: the maintained ones plus any added through `messages`. */
  languages: InterfaceLanguage[];
}

const I18nContext = /* @__PURE__ */ createContext<I18nState>({ locale: "en", dir: "ltr", t: english, languages: INTERFACE_LANGUAGES });

export interface I18nProviderProps {
  /** The language wanted, e.g. `de-CH` or the browser's; matched to the nearest pack, English when none. */
  language?: string;
  /**
   * Extra or changed interface text, by language tag: `{ it: {...} }` adds Italian, `{ de: { "site.signIn": "Login" } }`
   * changes one German string. A language added here needs a `name` in `names`, or the browser's name for it is used.
   */
  messages?: Record<string, Messages>;
  /** Names for languages added through `messages`, e.g. `{ it: "Italiano" }`. */
  names?: Record<string, string>;
  /** Limit the interface languages offered (tags). Default: all of them. */
  offered?: string[];
  /** The app, or the part of it, to show in that language. */
  children: ReactNode;
}

function nameOf(code: string, names?: Record<string, string>): string {
  if (names?.[code]) return names[code]!;
  try {
    const n = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;
    return n.charAt(0).toLocaleUpperCase(code) + n.slice(1);
  } catch {
    return code;
  }
}

const RTL = new Set(["ar", "he", "fa", "ur", "ps", "dv", "yi"]);

/**
 * Sets the interface language for everything inside it. Without one, components show English. Packs other than English
 * load on first use, so an app only downloads the language it shows.
 */
export function I18nProvider({ language, messages, names, offered, children }: I18nProviderProps): ReactElement {
  const languages = useMemo(() => {
    const all = [...INTERFACE_LANGUAGES];
    for (const code of Object.keys(messages ?? {})) if (!all.some((l) => l.code === code)) all.push({ code, name: nameOf(code, names) });
    return offered?.length ? all.filter((l) => offered.some((o) => primary(o) === primary(l.code))) : all;
  }, [messages, names, offered]);
  const locale =
    matchLanguage(
      language,
      languages.map((l) => l.code),
    ) ?? "en";
  const [loaded, setLoaded] = useState<{ code: string; messages: Messages } | null>(null);

  useEffect(() => {
    const load = PACKS[primary(locale)];
    if (!load || loaded?.code === locale) return;
    let live = true;
    load()
      .then((m) => live && setLoaded({ code: locale, messages: m.default }))
      .catch((e) => console.warn("[regolith-ui] interface language", locale, e));
    return () => {
      live = false;
    };
  }, [locale, loaded?.code]);

  const value = useMemo<I18nState>(() => {
    const pack = loaded?.code === locale ? loaded.messages : undefined;
    const own = messages?.[locale] ?? messages?.[primary(locale)];
    const merged: Messages | undefined = pack || own ? { ...pack, ...own } : undefined;
    return {
      locale,
      dir: RTL.has(primary(locale)) ? "rtl" : "ltr",
      t: Object.assign((key: MessageKey, values?: MessageValues) => translate(key, values, merged, locale), { locale }),
      languages,
    };
  }, [locale, loaded, messages, languages]);

  return (
    <I18nContext.Provider value={value}>
      <div className="rgl-i18n" lang={locale} dir={value.dir}>
        {children}
      </div>
    </I18nContext.Provider>
  );
}

/** The translate function for the current interface language: `t("site.signIn")`, `t("legend.count", { count: 3 })`. */
export function useT(): Translate {
  return useContext(I18nContext).t;
}

/** The interface language, its direction and the languages on offer. */
export function useI18n(): I18nState {
  return useContext(I18nContext);
}
