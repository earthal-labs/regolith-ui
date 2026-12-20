import type { ReactElement, ReactNode } from "react";
import { PortalProvider, useOptionalPortal } from "../portal/PortalContext";
import type { PortalAdapter } from "../portal/types";
import type { MenuItem } from "../ui/Dropdown";
import { AppProviders, SiteBar, type AppBaseProps, type SiteHome, type SiteLink } from "./AppFrame";
import { useT } from "../i18n/I18n";

/** The app's pages: Datasets as the site bar's tab, Home behind the site's name, and pages in the user menu (the rest). */
export type SiteSection = "home" | "datasets" | "map" | "notifications" | "content" | "groups" | "organization" | "settings";

/** Pages the portal (CatalogPortalApp) shows itself. */
export type PortalSection = Exclude<SiteSection, "map" | "notifications">;

export interface SiteNavOptions {
  /** Where the portal (CatalogPortalApp) is, e.g. "./portal.html". Gives the Datasets tab, and the user menu's pages when a portal backend is set. */
  portalHref?: string;
  /** The portal opens on its Home page (CatalogPortalApp `home`): the site's name leads there, and Datasets moves to `#datasets`. */
  home?: boolean;
  /** Where the map (CatalogExplorerApp) is, e.g. "./map.html". The bar then has a Map tab that leads there. */
  mapHref?: string;
  /**
   * The Map tab, after Catalog, for a site with a map page (`mapHref`). Default true; `false` leaves it out, for a
   * site whose maps open only from their items or that lists the map page among its own `links`.
   */
  mapTab?: boolean;
  /** Your notifications page. The user menu lists Notifications only when it is set. */
  notificationsHref?: string;
  /** Your own settings page, instead of the portal's built-in one. */
  settingsHref?: string;
  /** The page to mark as this one. */
  current?: SiteSection | null;
  /** This page sits inside `current` (an item page under Datasets) rather than being it. */
  inside?: boolean;
  /** Handle a portal page in the app instead of loading it (the portal switches pages this way). Other pages stay links. */
  onNavigate?: (section: PortalSection) => void;
  /** More tabs after the built-in ones. */
  links?: SiteLink[];
}

export interface SiteNav {
  /** Tabs: Catalog, Map (with `mapTab`), then your links. */
  links: SiteLink[];
  /** The user menu's pages: Notifications, My content, Groups, Organization, Account. Sign out is added by the menu. */
  menu: MenuItem[];
  /** Where the site's name leads: the portal's first page (Home, or Datasets without one). Unset without a portal. */
  homeLink?: SiteHome;
  /** Whether the user menu ends with Sign out. False when the menu leads to the portal's Account page, which has it. */
  signOut: boolean;
}

/** The hash of each portal page. Datasets is the portal's own address unless the portal opens on Home. */
export function portalHash(section: PortalSection, home = false): string {
  switch (section) {
    case "home":
      return "";
    case "datasets":
      return home ? "#datasets" : "";
    default:
      return `#${section}`;
  }
}

/**
 * The site's navigation, the same on every page. The tabs are Catalog (the datasets page), Map when the site has a map
 * page (`mapHref`), then your `links`; the site's name leads to the portal's first page (Home, when it has one). The
 * signed-in user's menu: Account, Notifications (when you have that page), My content, Groups and Organization (people
 * who can see members or configure the portal). A page someone can't use is left out.
 */
export function useSiteNav({
  portalHref,
  home = false,
  mapHref,
  mapTab = true,
  notificationsHref,
  settingsHref,
  current,
  inside = false,
  onNavigate,
  links = [],
}: SiteNavOptions): SiteNav {
  const portal = useOptionalPortal();
  const t = useT();
  const self = portal?.self;
  const at = (s: PortalSection) => (portalHref ?? "") + portalHash(s, home) || "./";
  const handler = (s: SiteSection) =>
    onNavigate && s !== "map" && s !== "notifications" && !(s === "settings" && settingsHref !== undefined) ? () => onNavigate(s) : undefined;
  const tab = (section: SiteSection, label: string, href: string): SiteLink => {
    const onClick = handler(section);
    return { label, href, current: current === section ? (inside ? "section" : true) : false, ...(onClick ? { onClick } : {}) };
  };
  const item = (section: SiteSection, label: string, href: string): MenuItem => {
    const onSelect = handler(section);
    return { label, href, ...(onSelect ? { onSelect } : {}), ...(current === section ? { current: true } : {}) };
  };

  const tabs: SiteLink[] = [];
  // Catalog (the datasets page), then Map: the open workspace where anyone puts layers together. The site's name leads
  // Home, so Home needs no tab.
  if (portalHref !== undefined) tabs.push(tab("datasets", t("site.catalog"), at("datasets")));
  if (mapTab && mapHref !== undefined) tabs.push(tab("map", t("kind.map"), mapHref));

  const menu: MenuItem[] = [];
  if (self) {
    // Account first, then the person's things, then the organization's.
    if (settingsHref !== undefined || portalHref !== undefined) menu.push(item("settings", t("app.account"), settingsHref ?? at("settings")));
    if (notificationsHref !== undefined) menu.push(item("notifications", t("site.notifications"), notificationsHref));
    if (portalHref !== undefined) {
      menu.push(item("content", t("site.myContent"), at("content")));
      menu.push(item("groups", t("app.groups"), at("groups")));
      if (portal.can("members:view") || portal.can("portal:configure")) menu.push(item("organization", t("site.organization"), at("organization")));
    }
  }
  const first: PortalSection = home ? "home" : "datasets";
  const onHome = handler(first);
  const homeLink: SiteHome | undefined = portalHref !== undefined ? { href: at(first), ...(onHome ? { onClick: onHome } : {}) } : undefined;
  // The portal's own Account page has Sign out (with Delete account), so the menu doesn't repeat it.
  const signOut = !(self && settingsHref === undefined && portalHref !== undefined);
  return { links: [...tabs, ...links], menu, signOut, ...(homeLink ? { homeLink } : {}) };
}

export interface SitePageProps extends AppBaseProps, Omit<SiteNavOptions, "onNavigate"> {
  /** The portal backend, for the user menu's pages and the user's role. */
  portal?: PortalAdapter;
  /** Buttons on the right of the bar, before the user menu. */
  actions?: ReactNode;
  /** The page's content. */
  children: ReactNode;
}

/**
 * A page of your own (an upload wizard, a notifications page) under the same site bar as CatalogPortalApp and
 * CatalogExplorerApp: same name, tabs and user menu. Pass the same `catalogUrl`, `auth`, `portal`, `portalHref`, `home`,
 * `mapHref` and `mapTab` as the templates.
 */
export function SitePage({
  portal,
  portalHref,
  home,
  mapHref,
  mapTab,
  notificationsHref,
  settingsHref,
  current = null,
  inside,
  links,
  actions,
  title,
  subtitle,
  logo,
  children,
  ...data
}: SitePageProps): ReactElement {
  const page = (
    <SitePageBody {...{ portalHref, home, mapHref, mapTab, notificationsHref, settingsHref, current, inside, links, actions, title, subtitle, logo }}>
      {children}
    </SitePageBody>
  );
  return <AppProviders {...data}>{portal ? <PortalProvider adapter={portal}>{page}</PortalProvider> : page}</AppProviders>;
}

function SitePageBody({
  title,
  subtitle,
  logo,
  actions,
  children,
  ...nav
}: Omit<SitePageProps, "portal" | keyof AppBaseProps> & Pick<AppBaseProps, "title" | "subtitle" | "logo">) {
  const { links, menu, homeLink, signOut } = useSiteNav(nav);
  return (
    <div className="rgl-portal">
      <SiteBar title={title} subtitle={subtitle} logo={logo} links={links} menu={menu} homeLink={homeLink} signOut={signOut} actions={actions} />
      <main className="rgl-portal__main">{children}</main>
    </div>
  );
}
