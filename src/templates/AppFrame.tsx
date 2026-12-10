import type { RequestTransformFunction } from "maplibre-gl";
import type { ReactElement, ReactNode } from "react";
import { AuthProvider, useAuth, useAuthFetch, type AuthAdapter, type AuthFetchOptions } from "../auth/AuthContext";
import { UserMenu } from "../auth/components";
import type { FetchLike } from "../catalog/load";
import { CatalogUpdateNotice } from "../components/CatalogUpdateNotice";
import { PortolanProvider, usePortolan, type CatalogRefreshOptions } from "../context/PortolanContext";
import { HeaderBar } from "../layout/Shell";
import { Notice } from "../layout/feedback";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { safeHref } from "../catalog/url";
import type { WebMapAdapter } from "../webmap/adapter";

/** Options every template shares: where the data is, how to reach it, and how the header looks. */
export interface AppBaseProps {
  /** URL of the root catalog.json (or one collection.json). */
  catalogUrl: string;
  /** App title; defaults to the catalog's (or the collection's) title. */
  title?: ReactNode;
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
  return (
    <PortolanProvider
      catalogUrl={catalogUrl}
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
        <button type="button" className="rgl-button" onClick={reset}>
          Try again
        </button>
      </Notice>
    </div>
  );
}

/** The providers behind every template: auth (when given) around the catalog. */
export function AppProviders(props: AppBaseProps & { initialVisible?: string[]; children: ReactNode }) {
  const data = <DataProvider {...props} />;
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

/**
 * The app's top bar: the site's name, then tabs for its pages, then the catalog update notice,
 * `actions` and sign-in on the right. One line, the full width. The portal and the map explorer share it, so moving
 * between them keeps the same header.
 */
export function SiteBar({
  title,
  subtitle,
  logo,
  links,
  actions,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  links: SiteLink[];
  actions?: ReactNode;
}): ReactElement {
  const { catalog } = usePortolan();
  const auth = useAuth();
  const name = title ?? catalog?.title ?? "Catalog";
  return (
    <header className="rgl-portalbar">
      <div className="rgl-portalbar__inner">
        <p className="rgl-portalbar__brand">
          {logo ? <span className="rgl-portalbar__logo">{logo}</span> : null}
          <span className="rgl-trim">{name}</span>
          {subtitle ? <span className="rgl-portalbar__subtitle rgl-trim">{subtitle}</span> : null}
        </p>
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
        <div className="rgl-portalbar__actions">
          <CatalogUpdateNotice variant="inline" />
          {actions}
          {auth ? <UserMenu /> : null}
        </div>
      </div>
    </header>
  );
}
