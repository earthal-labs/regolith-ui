import { Languages } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { sameLanguage } from "../catalog/load";
import type { CatalogLanguage } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { Dropdown } from "../ui/Dropdown";
import { useI18n } from "../i18n/I18n";

const KEY = "rgl-language";

interface LanguageState {
  /** The language to read the catalog in: the visitor's choice, else the site's default, else the browser's. */
  language: string | undefined;
  /** The visitor picked a language from the menu. Remembered on this device. */
  choose: (code: string) => void;
  /** The site's default (Organization > Site), used until the visitor picks one. `undefined` follows the browser. */
  setSiteDefault: (code: string | undefined) => void;
  /** Interface languages the site offers (Organization > Site); `undefined` offers all of them. */
  offered: string[] | undefined;
  setOffered: (codes: string[] | undefined) => void;
}

const LanguageContext = createContext<LanguageState | null>(null);

function stored(): string | undefined {
  try {
    return globalThis.localStorage?.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function browserLanguage(): string | undefined {
  return typeof navigator === "undefined" ? undefined : navigator.language || undefined;
}

/**
 * Holds which language a template reads its catalog in. `initial` is the app's default: `"auto"` (or nothing) follows
 * the visitor's browser, or give a tag such as `de`. A site default from Organization > Site wins over it, and the
 * visitor's own choice from the language menu wins over both.
 */
export function CatalogLanguageProvider({ initial, children }: { initial?: string; children: ReactNode }): ReactElement {
  const [chosen, setChosen] = useState<string | undefined>(stored);
  const [siteDefault, setSiteDefault] = useState<string | undefined>(undefined);
  const [offered, setOffered] = useState<string[] | undefined>(undefined);
  const choose = useCallback((code: string) => {
    setChosen(code);
    try {
      globalThis.localStorage?.setItem(KEY, code);
    } catch {
      // Private browsing: the choice lasts for this page only.
    }
  }, []);
  const appDefault = initial && initial !== "auto" ? initial : browserLanguage();
  const language = chosen ?? siteDefault ?? appDefault;
  const value = useMemo(() => ({ language, choose, setSiteDefault, offered, setOffered }), [language, choose, offered]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** The template's catalog language and how to change it; null outside a template. */
export function useCatalogLanguage(): LanguageState | null {
  return useContext(LanguageContext);
}

/** A language's name in itself ("Deutsch"), from the catalog or the browser. */
export function languageName(l: CatalogLanguage): string {
  if (l.name) return l.name;
  try {
    const name = new Intl.DisplayNames([l.code], { type: "language" }).of(l.code) ?? l.code;
    // Menus list language names capitalised ("Français"), though some languages write them in lower case in a sentence.
    return name.charAt(0).toLocaleUpperCase(l.code) + name.slice(1);
  } catch {
    return l.code;
  }
}

/** The languages a menu offers: the interface's, then any more the catalog is published in, one entry per language. */
export function menuLanguages(ui: CatalogLanguage[], catalog: CatalogLanguage[]): CatalogLanguage[] {
  const out: CatalogLanguage[] = [];
  for (const l of [...ui, ...catalog]) if (!out.some((o) => sameLanguage(o.code, l.code))) out.push(l);
  return out;
}

/**
 * The language menu in a template's header: the interface languages on offer plus any the catalog is published in (Portolan's
 * alternate-language trees). Picking one switches the interface and re-reads the catalog in it; anything untranslated
 * keeps its own language. Hidden when there is only one.
 */
export function LanguageMenu(): ReactElement | null {
  const { catalog } = usePortolan();
  const { languages, locale, t } = useI18n();
  const state = useCatalogLanguage();
  const offered = menuLanguages(languages, catalog?.languages ?? []);
  if (!state || offered.length < 2) return null;
  const shown = state.language ?? catalog?.language?.code ?? locale;
  const current = offered.find((l) => l.code.toLowerCase() === shown.toLowerCase()) ?? offered.find((l) => sameLanguage(l.code, shown));
  return (
    <Dropdown
      label={t("app.language")}
      trigger={<Languages size={18} aria-hidden="true" />}
      items={offered.map((l) => ({
        label: languageName(l),
        selected: l === current,
        onSelect: () => state.choose(l.code),
      }))}
    />
  );
}
