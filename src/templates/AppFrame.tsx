import { House, Menu } from "lucide-react";
import type { RequestTransformFunction } from "maplibre-gl";
import { useEffect, useMemo, type ReactElement, type ReactNode } from "react";
import { AuthProvider, useAuth, useAuthFetch, type AuthAdapter, type AuthFetchOptions } from "../auth/AuthContext";
import { UserMenu } from "../auth/components";
import type { FetchLike } from "../catalog/load";
import { CatalogUpdateNotice } from "../components/CatalogUpdateNotice";
import { Map, type MapProps } from "../components/Map";
import { MapProblems } from "../components/MapProblems";
import { PortolanProvider, useCollection, usePortolan, type CatalogRefreshOptions } from "../context/PortolanContext";
import { HeaderBar } from "../layout/Shell";
import { Notice } from "../layout/feedback";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { safeHref } from "../catalog/url";
import { useOptionalPortal } from "../portal/PortalContext";
import { useApplySiteBrand, useSiteBrand, useSiteFeaturedState } from "../portal/brand";
import { StaticSiteProvider } from "../portal/StaticSite";
import type { SiteBrand } from "../portal/types";
import type { SiteContent } from "../catalog/siteContent";
import { BasemapProvider, SiteBasemapSettings } from "../basemaps/BasemapContext";
import type { BasemapSettings } from "../catalog/basemaps";
import { viewerConfig, type StartView } from "../catalog/viewer";
import type { BasemapOption } from "../tools/basemapOptions";
import { brandImageOk } from "../portal/brandCore";
import { SiteBanner } from "../portal/SiteBanner";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { NARROW_SCREEN, useMediaQuery } from "../ui/media";
import type { WebMapAdapter } from "../webmap/adapter";
import { Button } from "../ui/Button";
import { CatalogLanguageProvider, LanguageMenu, useCatalogLanguage } from "./LanguageMenu";
import { I18nProvider, useT, type Messages, type Translate } from "../i18n/I18n";
import { textIn, type LocalText } from "../i18n/core";

export { textIn };

/** Options every template shares: where the data is, how to reach it, and how the header looks. */
export interface AppBaseProps {
  /** URL of the root catalog.json (or one collection.json). */
  catalogUrl: string;
  /** App title; defaults to the catalog's (or the collection's) title. */
  title?: ReactNode;
  /** A short line beside the title. */
  subtitle?: ReactNode;
  /** Logo or icon before the title. */
  logo?: ReactNode;
  /** Custom fetch for catalog JSON, e.g. to sign URLs. */
  fetch?: FetchLike;
  /** Passed to MapLibre for tile and style requests (headers, signed URLs). */
  transformRequest?: RequestTransformFunction;
  /** Sign-in: adds a user menu, lock badges, and sends the session with catalog requests. The server must still enforce access. */
  auth?: AuthAdapter;
  /** How the session is sent with catalog requests when `auth` is set. */
  authFetch?: AuthFetchOptions;
  /** Re-read the catalog while open (milliseconds, or options); the header then shows when newer data loaded. */
  refresh?: number | CatalogRefreshOptions;
  /** Saved web maps (createHttpWebMaps or your own): listed beside the datasets, and saved from the map viewer. */
  webMaps?: WebMapAdapter;
  /**
   * The language to read a translated catalog in (Portolan's alternate-language trees): `"auto"` (default) follows the
   * visitor's browser, or give a tag such as `de`. A site default (Organization > Site) and the visitor's own choice
   * from the language menu win over it. Untranslated text keeps its own language.
   */
  language?: string;
  /** Interface languages to offer (tags), e.g. `["en", "de"]`. Default: every maintained language plus any in `messages`. */
  interfaceLanguages?: string[];
  /**
   * Extra or changed interface text, by language: `{ it: {...} }` adds Italian, `{ de: { "site.catalog": "Daten" } }`
   * changes one German string. See docs/translations.md.
   */
  messages?: Record<string, Messages>;
  /** Names for languages added through `messages`, in themselves, e.g. `{ it: "Italiano" }`. */
  languageNames?: Record<string, string>;
  /**
   * Basemaps for every map in the app: your own (a PMTiles file, a style, or XYZ/WMTS tiles), which one maps open on,
   * and `allowOnline: false` to use only yours with no request to an outside basemap service. The catalog's
   * `"regolith:viewer".basemaps` fills what this leaves out; Organization > Site > Basemaps wins over both.
   */
  basemapSettings?: BasemapSettings;
  /**
   * Where maps open: `{ center: [lon, lat], zoom }`, `{ bbox }` or `{ bookmark: "name" }` (one of the catalog's
   * bookmarks). Default: the catalog's `"regolith:viewer".view`, else the area of its data. The area set on
   * Organization > Site (or `site.map.bbox`) wins over it; a link's own view and a saved map's view win over both.
   */
  view?: StartView;
  /**
   * The site's settings when there is no portal backend: name and logo, language, Home text, featured datasets, footer
   * links, a banner, and map defaults (see docs/static-sites.md). The catalog's `"regolith:viewer".site` fills what this
   * leaves out. With a portal, Organization > Site is used instead.
   */
  site?: SiteContent;
}

/**
 * Passes Organization > Site > Maps (or, without a portal, the `site` prop's map settings) to every map: the basemaps
 * and the area maps open on. Put it inside both the portal and the app providers.
 */
export function SiteBasemaps(): ReactElement {
  const featured = useSiteFeaturedState();
  const map = featured?.map;
  const { setSiteStartView } = usePortolan();
  const area = map?.bbox?.join();
  useEffect(() => {
    setSiteStartView(area ? { bbox: area.split(",").map(Number) as [number, number, number, number] } : undefined);
  }, [area, setSiteStartView]);
  const settings: BasemapSettings | undefined | "pending" =
    featured === undefined
      ? "pending"
      : map && (map.basemaps !== undefined || map.basemap !== undefined || map.allowOnlineBasemaps !== undefined)
        ? { basemaps: map.basemaps, default: map.basemap, allowOnline: map.allowOnlineBasemaps }
        : undefined;
  return <SiteBasemapSettings settings={settings} />;
}

/** Options the templates set for AppProviders beyond AppBaseProps. */
interface AppProviderExtras {
  initialVisible?: string[];
  /** The public basemaps offered while online ones are allowed. Default DEFAULT_BASEMAPS. */
  publicBasemaps?: BasemapOption[];
  /** A portal is present: hold maps until its basemap settings are read. */
  awaitSiteSettings?: boolean;
}

/** The app's basemap setting, from props, the catalog and (through SiteBasemaps) the organization. */
function AppBasemaps({
  settings,
  publicBasemaps,
  awaitSite,
  children,
}: {
  settings?: BasemapSettings;
  publicBasemaps?: BasemapOption[];
  awaitSite?: boolean;
  children: ReactNode;
}) {
  const { catalog, status, catalogUrl } = usePortolan();
  const catalogSettings = useMemo(() => viewerConfig(catalog).basemaps, [catalog]);
  // Without basemaps in props, the catalog's own setting may decide the first basemap: wait for it.
  const waiting = !settings?.basemaps && settings?.allowOnline === undefined && status === "loading";
  return (
    <BasemapProvider
      settings={settings}
      catalogSettings={catalogSettings}
      publicOptions={publicBasemaps}
      awaitSite={awaitSite}
      waiting={waiting}
      catalogUrl={catalogUrl}
    >
      {children}
    </BasemapProvider>
  );
}

/** The interface language follows the same choice as the catalog's: the visitor's, else the site's, else the app's. */
function InterfaceLanguage({
  messages,
  names,
  offered,
  children,
}: {
  messages?: Record<string, Messages>;
  names?: Record<string, string>;
  offered?: string[];
  children: ReactNode;
}) {
  const state = useCatalogLanguage();
  return (
    <I18nProvider language={state?.language} messages={messages} names={names} offered={offered ?? state?.offered}>
      {children}
    </I18nProvider>
  );
}

/** Calls `children` with the translate function, for a template that renders inside the providers it sets up. */
export function Translated({ children }: { children: (t: Translate) => ReactNode }): ReactElement {
  return <>{children(useT())}</>;
}

function DataProvider({
  catalogUrl,
  fetch,
  transformRequest,
  authFetch,
  refresh,
  initialVisible,
  webMaps,
  basemapSettings,
  publicBasemaps,
  awaitSiteSettings,
  site,
  view,
  children,
}: AppBaseProps & AppProviderExtras & { children: ReactNode }) {
  const signedFetch = useAuthFetch(authFetch);
  const auth = useAuth();
  const language = useCatalogLanguage()?.language;
  return (
    <PortolanProvider
      catalogUrl={catalogUrl}
      language={language}
      initialVisible={initialVisible}
      fetch={fetch ?? (auth ? signedFetch : undefined)}
      transformRequest={transformRequest}
      refresh={refresh}
      webMaps={webMaps}
      view={view}
    >
      <StaticSiteProvider site={site}>
        <AppBasemaps settings={basemapSettings} publicBasemaps={publicBasemaps} awaitSite={awaitSiteSettings}>
          <ErrorBoundary fallback={(error, reset) => <AppError error={error} reset={reset} />}>{children}</ErrorBoundary>
        </AppBasemaps>
      </StaticSiteProvider>
    </PortolanProvider>
  );
}

/** What a template shows instead of a blank page when something inside it throws. */
function AppError({ error, reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <div className="rgl-apperror">
      <Notice kind="error" title={t("app.somethingWentWrongShowing")}>
        <p>{t("app.tryAgainOrReload")}</p>
        <p className="rgl-muted">{error.message}</p>
        <Button onClick={reset}>{t("app.tryAgain")}</Button>
      </Notice>
    </div>
  );
}

/** The providers behind every template: auth (when given) around the catalog. */
export function AppProviders(props: AppBaseProps & AppProviderExtras & { children: ReactNode }) {
  const data = (
    <CatalogLanguageProvider initial={props.language}>
      <InterfaceLanguage messages={props.messages} names={props.languageNames} offered={props.interfaceLanguages}>
        <DataProvider {...props} />
      </InterfaceLanguage>
    </CatalogLanguageProvider>
  );
  return props.auth ? <AuthProvider adapter={props.auth}>{data}</AuthProvider> : data;
}

/**
 * The map of a template about one dataset: it opens on the dataset's extent, unless the app says where (`bounds`).
 * The extent is known once the catalog has loaded; the map fits it then. A dataset that can't be drawn says why.
 */
export function DatasetMap({ collectionId, bounds, children, ...map }: MapProps & { collectionId: string }): ReactElement {
  const extent = useCollection(collectionId)?.bbox;
  return (
    <Map {...map} bounds={bounds ?? extent}>
      {children}
      <MapProblems />
    </Map>
  );
}

/** Applies the site's language settings (Organization > Site, or the `site` prop): its default language and the ones its menu offers. */
function useSiteLanguages(site: SiteBrand, loading: boolean): void {
  const languageState = useCatalogLanguage();
  const setSiteLanguage = languageState?.setSiteDefault;
  const setSiteLanguages = languageState?.setOffered;
  const siteLanguages = site.languages?.join(",");
  useEffect(() => {
    if (loading) return;
    setSiteLanguage?.(site.language && site.language !== "auto" ? site.language : undefined);
    setSiteLanguages?.(siteLanguages ? siteLanguages.split(",") : undefined);
  }, [site.language, siteLanguages, loading, setSiteLanguage, setSiteLanguages]);
}

/**
 * A template's header: title (falling back to the catalog's), subtitle, logo, actions, the language menu and the user
 * menu when signed-in is possible, with the site's banner under it while one is on. The compact header of the templates
 * about one dataset and of a map that stands alone; a site with several pages uses `SiteBar`.
 */
export function AppHeader({
  title,
  fallbackTitle,
  subtitle,
  logo,
  actions,
}: {
  title?: ReactNode;
  fallbackTitle?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  actions?: ReactNode;
}) {
  const t = useT();
  const { catalog } = usePortolan();
  const auth = useAuth();
  // The site's settings (the `site` prop or the catalog's) reach this header as they reach the site bar.
  const { brand: site, loading: siteLoading } = useSiteBrand();
  useSiteLanguages(site, siteLoading);
  const all = (
    <>
      <CatalogUpdateNotice variant="inline" />
      {actions}
      {site.languageMenu === false ? null : <LanguageMenu />}
      {auth ? <UserMenu /> : null}
    </>
  );
  return (
    <>
      <HeaderBar title={title ?? fallbackTitle ?? catalog?.title ?? t("site.catalog")} subtitle={subtitle} logo={logo} actions={all} />
      <SiteBanner fluid />
    </>
  );
}

/** A tab in the site bar: a page of your app. */
export interface SiteLink {
  /**
   * The tab's text: one string, or one per interface language (`{ en: "About", de: "Über uns" }`). A per-language label
   * follows the language menu; a language without its own falls back to its base language, then English, then the first.
   */
  label: LocalText;
  href: string;
  /** This page (`aria-current="page"`), or `"section"` for a page inside it (an item page under Datasets). */
  current?: boolean | "section";
  /** Handle the click in the app instead of following the link (the link still works in a new tab). */
  onClick?: () => void;
}

/** Where the site's name leads: the site's first page (Home). A link, or a button-like link with `onClick` for an app that routes itself. */
export interface SiteHome {
  href: string;
  onClick?: () => void;
}

/**
 * The app's top bar: the site's name at the far left (a link Home with `homeLink`), then tabs for its pages, then the catalog update notice,
 * `actions` and sign-in on the right. One line, the full width. The portal and the map explorer share it, so moving
 * between them keeps the same header. On a phone the name gives way to a mark (the logo, or a Home icon), and two or
 * more tabs fold into one menu button, so the bar never scrolls sideways.
 */
export function SiteBar({
  title,
  subtitle,
  logo,
  links,
  menu,
  homeLink,
  signOut = true,
  actions,
  center,
  fluid = false,
  banner = true,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  links: SiteLink[];
  /** Something for the middle of the bar, centred on the page (a map viewer's map title). Hidden on phones. */
  center?: ReactNode;
  /** Run the bar the full width of the window (a full-screen map) instead of the site's content column (`--rgl-page-width`, 80rem by default). */
  fluid?: boolean;
  /** Show the organization's banner (Organization > Site > Banner) under the bar while it is on. Default true. */
  banner?: boolean;
  /** The user menu's pages (useSiteNav gives them). Sign out is added after them unless `signOut` is false. */
  menu?: MenuItem[];
  /** End the user menu with Sign out (default). useSiteNav says false when the menu leads to an Account page that has it. */
  signOut?: boolean;
  /** Makes the site's name a link to the site's first page. There is no back arrow: the name and the tabs are the way around. */
  homeLink?: SiteHome;
  actions?: ReactNode;
}): ReactElement {
  const t = useT();
  const { catalog, status } = usePortolan();
  const auth = useAuth();
  const portal = useOptionalPortal();
  // While the catalog loads, a quiet bar holds the name's place: showing "Catalog" and then swapping in the real name
  // would flash the wrong word and shove the tabs sideways.
  // An administrator's brand (Organization > Site) wins over the app's own title and logo. Until the portal answers on a
  // first visit, the name waits too, so a deploy's default name never flashes before the site's own.
  const { brand: site, loading: siteLoading } = useSiteBrand();
  // The site's default language (Organization > Site), until the visitor picks one from the menu.
  useSiteLanguages(site, siteLoading);
  const pending = siteLoading || (!site.name && title === undefined && !catalog?.title && status === "loading");
  const name = site.name || (title ?? catalog?.title ?? t("site.catalog"));
  useApplySiteBrand(site, pending ? undefined : typeof name === "string" ? name : undefined);
  const mark = brandImageOk(site.logo) ? <img className="rgl-portalbar__logoimg" src={site.logo} alt="" /> : logo;
  // A phone's bar has room for a mark, not a name: the logo, or a Home icon where the name is the way Home. The name
  // stays in the page for screen readers. With neither, the name is all there is, so it stays and shortens.
  const asMark = !!mark || !!homeLink;
  // On a first visit the portal hasn't said yet whether the site has a logo. The Home icon waits for the answer, its
  // place held, so a site with a logo never shows the icon first.
  const markPending = siteLoading && !mark;
  const brand = (
    <>
      {mark ? (
        <span className="rgl-portalbar__logo">{mark}</span>
      ) : homeLink ? (
        <span className={markPending ? "rgl-portalbar__homeicon rgl-portalbar__homeicon--pending" : "rgl-portalbar__homeicon"}>
          {markPending ? null : <House size={20} aria-hidden="true" />}
        </span>
      ) : null}
      {pending ? <span className="rgl-portalbar__pending" aria-hidden="true" /> : <span className="rgl-trim rgl-portalbar__name">{name}</span>}
    </>
  );
  // Phones: two or more pages fold into one menu button at the start of the bar. One page stays a tab.
  const phone = useMediaQuery(NARROW_SCREEN);
  const folded = phone && links.length > 1;
  const language = t.locale ?? "en";
  const pagesMenu = folded ? (
    <nav className="rgl-portalbar__nav rgl-portalbar__nav--menu" aria-label={t("app.site")}>
      <Dropdown
        label={t("site.menu")}
        align="start"
        trigger={<Menu size={20} aria-hidden="true" />}
        items={links.map((l) => ({ label: textIn(l.label, language), href: l.href, current: !!l.current, ...(l.onClick ? { onSelect: l.onClick } : {}) }))}
      />
    </nav>
  ) : null;
  return (
    <>
      <header
        className={["rgl-portalbar", center ? "rgl-portalbar--center" : "", fluid ? "rgl-portalbar--fluid" : "", pending ? "rgl-portalbar--pending" : ""]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="rgl-portalbar__inner">
          <div className="rgl-portalbar__left">
            {pagesMenu}
            <div className="rgl-portalbar__start">
              <p className={asMark ? "rgl-portalbar__brand rgl-portalbar__brand--mark" : "rgl-portalbar__brand"}>
                {homeLink ? (
                  <a
                    className="rgl-portalbar__home"
                    href={safeHref(homeLink.href)}
                    onClick={
                      homeLink.onClick
                        ? (e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                            e.preventDefault();
                            homeLink.onClick!();
                          }
                        : undefined
                    }
                  >
                    {brand}
                  </a>
                ) : (
                  brand
                )}
                {subtitle ? <span className="rgl-portalbar__subtitle rgl-trim">{subtitle}</span> : null}
              </p>
            </div>
            {links.length && !folded ? (
              <nav className="rgl-portalbar__nav" aria-label={t("app.site")}>
                <ul className="rgl-portalbar__tabs">
                  {links.map((l) => (
                    <li key={l.href + JSON.stringify(l.label)}>
                      <a
                        className="rgl-portalbar__tab"
                        href={safeHref(l.href)}
                        aria-current={l.current === "section" ? "true" : l.current ? "page" : undefined}
                        onClick={
                          l.onClick
                            ? (e) => {
                                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                e.preventDefault();
                                l.onClick!();
                              }
                            : undefined
                        }
                      >
                        <span className="rgl-trim">{textIn(l.label, language)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
          {center ? <div className="rgl-portalbar__center">{center}</div> : null}
          <div className="rgl-portalbar__actions">
            <CatalogUpdateNotice variant="inline" />
            {actions}
            {site.languageMenu === false ? null : <LanguageMenu />}
            {auth || portal?.self ? <UserMenu items={menu} signOut={signOut} /> : null}
          </div>
        </div>
      </header>
      {banner ? <SiteBanner fluid={fluid} /> : null}
    </>
  );
}
