import { useOptionalPortal } from "../portal/PortalContext";
import type { Privilege, PortalSelf } from "../portal/types";
import type { SiteLink } from "./AppFrame";

/** The pages every site bar can link to. */
export type SiteSection = "datasets" | "groups" | "content" | "organization" | "map";

export interface SiteLinksOptions {
  /**
   * The portal page (CatalogPortalApp), e.g. "./portal.html". Datasets, Groups, My content and Organization link
   * there (`#groups`, `#content`, `#organization`). Without it, and without `onNavigate`, those tabs are left out.
   */
  portalHref?: string;
  /** The map page (CatalogExplorerApp), e.g. "./". Adds a Map tab. */
  mapHref?: string;
  /** The tab for this page. */
  current?: SiteSection;
  /** A page inside a section (a dataset's page under Datasets): that tab stays marked and leads back to the section. */
  inside?: SiteSection;
  /** Handle a click on a portal tab in the app instead of loading the page (the link still opens in a new tab). */
  onNavigate?: (section: Exclude<SiteSection, "map">) => void;
  /** More tabs after these, e.g. other pages of your app. */
  links?: SiteLink[];
}

/** The portal state the tabs depend on. `self` undefined means "still loading". */
export interface SiteLinksPortal {
  self: PortalSelf | null | undefined;
  can: (privilege: Privilege) => boolean;
}

const HASH: Record<Exclude<SiteSection, "map">, string> = { datasets: "", groups: "#groups", content: "#content", organization: "#organization" };

/**
 * The site bar's tabs, in one order and with one set of rules for every page: Datasets; Groups (with a portal);
 * My content (signed in); Organization (members:view or portal:configure); Map; then `links`. A tab a person's role
 * can't use is left out, never shown disabled.
 */
export function siteLinks(options: SiteLinksOptions, portal: SiteLinksPortal | null): SiteLink[] {
  const { portalHref, mapHref, current, inside, onNavigate, links = [] } = options;
  const out: SiteLink[] = [];
  const mark = (s: SiteSection): SiteLink["current"] => (current === s ? true : inside === s ? "section" : false);
  if (portalHref !== undefined || onNavigate) {
    const base = (portalHref ?? "").replace(/#.*$/, "");
    const tab = (label: string, s: Exclude<SiteSection, "map">): SiteLink => ({
      label,
      href: base + HASH[s] || "#",
      current: mark(s),
      onClick: onNavigate ? () => onNavigate(s) : undefined,
    });
    out.push(tab("Datasets", "datasets"));
    if (portal) {
      out.push(tab("Groups", "groups"));
      if (portal.self) out.push(tab("My content", "content"));
      if (portal.can("members:view") || portal.can("portal:configure")) out.push(tab("Organization", "organization"));
    }
  }
  if (mapHref !== undefined) out.push({ label: "Map", href: mapHref, current: mark("map") });
  return [...out, ...links];
}

/** siteLinks() for the portal of the nearest PortalProvider (or none). */
export function useSiteLinks(options: SiteLinksOptions): SiteLink[] {
  const portal = useOptionalPortal();
  return siteLinks(options, portal ? { self: portal.self, can: portal.can } : null);
}
