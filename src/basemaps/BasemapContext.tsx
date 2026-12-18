import type { RequestTransformFunction, StyleSpecification } from "maplibre-gl";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  basemapKind,
  basemapOrigins,
  basemapRequestAllowed,
  originOf,
  rasterTilesStyle,
  styleOrigins,
  type BasemapSettings,
  type BasemapSpec,
} from "../catalog/basemaps";
import { pmtilesBasemapStyle } from "../catalog/protomaps";
import { useT } from "../i18n/I18n";
import type { BasemapOption, BasemapStyle } from "../tools/basemapOptions";
import { DEFAULT_BASEMAPS } from "../tools/basemapOptions";

export interface BasemapContextValue {
  /** The basemaps people can choose from, the organization's own first. */
  options: BasemapOption[];
  /** The one maps open on. */
  defaultId: string | undefined;
  /** False: only the organization's own basemaps, and no request reaches an outside basemap service. */
  allowOnline: boolean;
  /** The setting is known (site settings read), so a map can open without a wrong first request. */
  ready: boolean;
  /** A basemap's style, loading the parts it needs. */
  styleOf: (option: BasemapOption) => Promise<string | StyleSpecification | null>;
  /** Wraps a map's request hook with the guard that keeps basemap requests on allowed hosts. */
  guard: (inner?: RequestTransformFunction) => RequestTransformFunction | undefined;
  /** Used by the templates to pass in the organization's settings: undefined for none, "pending" while they load. */
  setSiteSettings: (settings: BasemapSettings | undefined | "pending") => void;
}

const BasemapContext = createContext<BasemapContextValue | null>(null);

/** The basemap setting, or null outside a `<BasemapProvider>` (a map then uses its own `basemap` prop). */
export function useBasemaps(): BasemapContextValue | null {
  return useContext(BasemapContext);
}

export interface BasemapProviderProps {
  /** The organization's basemaps, the default and whether online ones are allowed. Organization > Site settings win over it. */
  settings?: BasemapSettings;
  /** The catalog's own setting (`"regolith:viewer".basemaps`), used where `settings` leaves a field out. */
  catalogSettings?: BasemapSettings;
  /** Hold maps until the organization's settings arrive (`SiteBasemapSettings`), so none opens on the wrong basemap. */
  awaitSite?: boolean;
  /** Hold maps for another reason (the catalog is still loading). */
  waiting?: boolean;
  /** The public basemaps to offer while online ones are allowed. Default `DEFAULT_BASEMAPS`. */
  publicOptions?: BasemapOption[];
  /** Where the catalog is: its host is always allowed, and relative basemap URLs resolve against the page. */
  catalogUrl?: string;
  /** The app, whose maps and basemap lists read the setting. */
  children?: ReactNode;
}

const EMPTY_STYLE = "data:application/json," + encodeURIComponent(JSON.stringify({ version: 8, sources: {}, layers: [] }));
const EMPTY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
/** What a refused request gets instead: an empty answer of the right kind, so the map carries on. */
function emptyFor(resourceType: string | undefined): string {
  if (resourceType === "Style") return EMPTY_STYLE;
  if (resourceType === "SpriteImage") return EMPTY_PNG;
  if (resourceType === "SpriteJSON") return "data:application/json,%7B%7D";
  if (resourceType === "Source") return "data:application/json," + encodeURIComponent(JSON.stringify({ tilejson: "2.2.0", tiles: [] }));
  return "data:application/x-protobuf;base64,";
}

const PREVIEW: Record<string, string> = {
  dark: "linear-gradient(135deg, #2b2f36 0 60%, #4a5260 60%)",
  black: "#15171a",
  white: "#ffffff",
  grayscale: "linear-gradient(135deg, #f0f0f0 0 60%, #c8c8c8 60%)",
  light: "linear-gradient(135deg, #f4f4f1 0 55%, #cfdbe6 55%)",
  tiles: "linear-gradient(135deg, #dfe8d6 0 50%, #c7d9e8 50%)",
  style: "linear-gradient(135deg, #f2f1ec 0 50%, #d9e2ea 50%)",
};

/** A basemap spec as an option the basemap list and maps understand. */
export function basemapOption(
  spec: BasemapSpec,
  opts: { lang?: string; allowOnline?: boolean; base?: string; learnOrigins?: (origins: string[]) => void } = {},
): BasemapOption {
  const kind = spec.kind ?? basemapKind(spec.url);
  const base = opts.base ?? (typeof location === "undefined" ? undefined : location.href);
  let style: BasemapStyle;
  if (kind === "pmtiles") style = () => pmtilesBasemapStyle(spec, { lang: opts.lang, allowOnline: opts.allowOnline, base });
  else if (kind === "tiles") style = rasterTilesStyle(spec);
  else {
    const href = originOf(spec.url, base) && base ? new URL(spec.url, base).href : spec.url;
    const learn = opts.learnOrigins;
    // With online basemaps off, read the style first: the hosts it keeps its tiles, fonts and icons on are part of it.
    style = opts.allowOnline === false && learn ? async () => (learn(await styleOrigins(href)), href) : href;
  }
  return { id: spec.id, title: spec.title, style, online: false, preview: PREVIEW[kind === "pmtiles" ? (spec.flavor ?? "light") : kind] };
}

/** Resolve a basemap option's style: a lazy one loads what it needs. */
export async function resolveBasemapStyle(option: BasemapOption): Promise<string | StyleSpecification | null> {
  return typeof option.style === "function" ? option.style() : option.style;
}

/**
 * The app-wide basemap setting, read by every map and the basemap list inside it. With `allowOnline: false` only the
 * organization's own basemaps are offered, and a guard answers any basemap request to another host with an empty
 * response, so nothing reaches an outside service.
 */
export function BasemapProvider({
  settings,
  catalogSettings,
  awaitSite = false,
  waiting = false,
  publicOptions = DEFAULT_BASEMAPS,
  catalogUrl,
  children,
}: BasemapProviderProps): ReactElement {
  const t = useT();
  const lang = t.locale;
  const [site, setSite] = useState<BasemapSettings | undefined | "pending">(awaitSite ? "pending" : undefined);
  // The organization's settings win, then the app's props, then the catalog's.
  const effective: BasemapSettings = useMemo(() => {
    const layers = [catalogSettings, settings, site === "pending" ? undefined : site].filter((x): x is BasemapSettings => !!x);
    const out: BasemapSettings = {};
    for (const l of layers) {
      if (l.basemaps !== undefined) out.basemaps = l.basemaps;
      if (l.default !== undefined) out.default = l.default;
      if (l.allowOnline !== undefined) out.allowOnline = l.allowOnline;
    }
    return out;
  }, [catalogSettings, settings, site]);
  const allowOnline = effective.allowOnline ?? true;
  const own = useMemo(() => effective.basemaps ?? [], [effective.basemaps]);
  // Hosts the organization's own styles load from, learned as each style is opened.
  const learned = useRef(new Set<string>());
  const learnOrigins = useCallback((origins: string[]) => origins.forEach((o) => learned.current.add(o)), []);
  const options = useMemo(() => {
    const mine = own.map((s) => basemapOption(s, { lang, allowOnline, learnOrigins }));
    const shared = allowOnline ? publicOptions : publicOptions.filter((o) => !o.online);
    const list = [...mine, ...shared.filter((o) => !mine.some((m) => m.id === o.id))];
    return list.length ? list : publicOptions.filter((o) => o.style === null).slice(0, 1);
  }, [own, lang, allowOnline, publicOptions, learnOrigins]);
  const defaultId = useMemo(() => {
    if (effective.default && options.some((o) => o.id === effective.default)) return effective.default;
    return (options.find((o) => o.online && o.style !== null) ?? options.find((o) => o.style !== null) ?? options[0])?.id;
  }, [effective.default, options]);
  const allowed = useMemo(() => {
    const base = typeof location === "undefined" ? undefined : location.href;
    const list = basemapOrigins(own, base);
    if (base) list.push(new URL(base).origin);
    const cat = catalogUrl ? originOf(catalogUrl, base) : undefined;
    if (cat) list.push(cat);
    return new Set(list);
  }, [own, catalogUrl]);
  const guard = useCallback(
    (inner?: RequestTransformFunction): RequestTransformFunction | undefined => {
      if (allowOnline) return inner;
      return (url, resourceType) => {
        const base = typeof location === "undefined" ? undefined : location.href;
        const origin = originOf(url, base);
        if (!(origin && learned.current.has(origin)) && !basemapRequestAllowed(url, resourceType, allowed, base)) return { url: emptyFor(resourceType) };
        return inner ? inner(url, resourceType) : { url };
      };
    },
    [allowOnline, allowed],
  );
  const value = useMemo<BasemapContextValue>(
    () => ({ options, defaultId, allowOnline, ready: site !== "pending" && !waiting, styleOf: resolveBasemapStyle, guard, setSiteSettings: setSite }),
    [options, defaultId, allowOnline, site, waiting, guard],
  );
  return <BasemapContext.Provider value={value}>{children}</BasemapContext.Provider>;
}

/** Passes settings in from inside the providers (the templates use it for Organization > Site). */
export function SiteBasemapSettings({ settings }: { settings: BasemapSettings | undefined | "pending" }): ReactElement | null {
  const ctx = useBasemaps();
  const set = ctx?.setSiteSettings;
  const key = JSON.stringify(settings ?? null);
  useEffect(() => {
    set?.(settings);
    // The settings object is compared by content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set, key]);
  return null;
}
