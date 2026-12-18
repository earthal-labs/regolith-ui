import type { RequestTransformFunction } from "maplibre-gl";
import { useEffect, type ReactElement, type ReactNode } from "react";
import { AuthProvider, useAuth, useAuthFetch, type AuthAdapter, type AuthFetchOptions } from "../auth/AuthContext";
import { UserMenu } from "../auth/components";
import type { FetchLike } from "../catalog/load";
import { CatalogUpdateNotice } from "../components/CatalogUpdateNotice";
import { PortolanProvider, usePortolan, type CatalogRefreshOptions } from "../context/PortolanContext";
import { HeaderBar } from "../layout/Shell";
import { Notice } from "../layout/feedback";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { safeHref } from "../catalog/url";
import { useOptionalPortal } from "../portal/PortalContext";
import { useApplySiteBrand, useSiteBrand } from "../portal/brand";
import { brandImageOk } from "../portal/brandCore";
import { SiteBanner } from "../portal/SiteBanner";
import type { MenuItem } from "../ui/Dropdown";
import type { WebMapAdapter } from "../webmap/adapter";
import { Button } from "../ui/Button";
import { CatalogLanguageProvider, LanguageMenu, useCatalogLanguage } from "./LanguageMenu";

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
   * from the site bar's language menu win over it. Untranslated text keeps its own language.
   */
  language?: string;
}

function DataProvider({
  catalogUrl,
  fetch,
  transformRequest,
  authFetch,
  refresh,
  initialVisible,
  webMaps,
  children,
}: AppBaseProps & { initialVisible?: string[]; children: ReactNode }) {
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
    >
      <ErrorBoundary fallback={(error, reset) => <AppError error={error} reset={reset} />}>{children}</ErrorBoundary>
    </PortolanProvider>
  );
}

/** What a template shows instead of a blank page when something inside it throws. */
function AppError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rgl-apperror">
      <Notice kind="error" title="Something went wrong showing this map">
        <p>Try again, or reload the page.</p>
        <p className="rgl-muted">{error.message}</p>
        <Button onClick={reset}>Try again</Button>
      </Notice>
    </div>
  );
}

/** The providers behind every template: auth (when given) around the catalog. */
export function AppProviders(props: AppBaseProps & { initialVisible?: string[]; children: ReactNode }) {
  const data = (
    <CatalogLanguageProvider initial={props.language}>
      <DataProvider {...props} />
    </CatalogLanguageProvider>
  );
  return props.auth ? <AuthProvider adapter={props.auth}>{data}</AuthProvider> : data;
}

/** A template's header: title (falling back to the catalog's), subtitle, logo, actions, and the user menu when signed-in is possible. */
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
  const { catalog } = usePortolan();
  const auth = useAuth();
  const all = (
    <>
      <CatalogUpdateNotice variant="inline" />
      {actions}
      {auth ? <UserMenu /> : null}
    </>
  );
  return <HeaderBar title={title ?? fallbackTitle ?? catalog?.title ?? "Catalog"} subtitle={subtitle} logo={logo} actions={all} />;
}

/** A tab in the site bar: a page of your app. */
export interface SiteLink {
  label: string;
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
 * between them keeps the same header.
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
  const { catalog, status } = usePortolan();
  const auth = useAuth();
  const portal = useOptionalPortal();
  // While the catalog loads, a quiet bar holds the name's place: showing "Catalog" and then swapping in the real name
  // would flash the wrong word and shove the tabs sideways.
  // An administrator's brand (Organization > Site) wins over the app's own title and logo. Until the portal answers on a
  // first visit, the name waits too, so a deploy's default name never flashes before the site's own.
  const { brand: site, loading: siteLoading } = useSiteBrand();
  // The site's default language (Organization > Site), until the visitor picks one from the menu.
  const setSiteLanguage = useCatalogLanguage()?.setSiteDefault;
  useEffect(() => {
    if (!siteLoading) setSiteLanguage?.(site.language && site.language !== "auto" ? site.language : undefined);
  }, [site.language, siteLoading, setSiteLanguage]);
  const pending = siteLoading || (!site.name && title === undefined && !catalog?.title && status === "loading");
  const name = site.name || (title ?? catalog?.title ?? "Catalog");
  useApplySiteBrand(site, pending ? undefined : typeof name === "string" ? name : undefined);
  const mark = brandImageOk(site.logo) ? <img className="rgl-portalbar__logoimg" src={site.logo} alt="" /> : logo;
  const brand = (
    <>
      {mark ? <span className="rgl-portalbar__logo">{mark}</span> : null}
      {pending ? <span className="rgl-portalbar__pending" aria-hidden="true" /> : <span className="rgl-trim">{name}</span>}
    </>
  );
  return (
    <>
      <header className={["rgl-portalbar", center ? "rgl-portalbar--center" : "", fluid ? "rgl-portalbar--fluid" : ""].filter(Boolean).join(" ")}>
        <div className="rgl-portalbar__inner">
          <div className="rgl-portalbar__left">
            <div className="rgl-portalbar__start">
              <p className="rgl-portalbar__brand">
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
            {links.length ? (
              <nav className="rgl-portalbar__nav" aria-label="Site">
                <ul className="rgl-portalbar__tabs">
                  {links.map((l) => (
                    <li key={l.href + l.label}>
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
                        <span className="rgl-trim">{l.label}</span>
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
