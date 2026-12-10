import type { ReactElement, ReactNode } from "react";
import { PortalProvider } from "../portal/PortalContext";
import type { PortalAdapter } from "../portal/types";
import { AppProviders, SiteBar, type AppBaseProps, type SiteLink } from "./AppFrame";
import { useSiteLinks, type SiteSection } from "./siteLinks";

export interface SitePageProps extends AppBaseProps {
  /** The portal page (CatalogPortalApp), e.g. "./portal.html". */
  portalHref?: string;
  /** The map page (CatalogExplorerApp), e.g. "./". */
  mapHref?: string;
  /** The portal backend, so the bar shows the tabs this person's role can use. */
  portal?: PortalAdapter;
  /** The tab this page belongs under (an Add Data page under "datasets"). Its tab is marked and leads back. */
  section?: SiteSection;
  /** More tabs after the shared ones. */
  links?: SiteLink[];
  /** Buttons in the bar before the user menu. */
  actions?: ReactNode;
  /** Your page, under the bar. Portal hooks (usePortal) and catalog hooks (usePortolan) work inside it. */
  children: ReactNode;
}

/**
 * A page of your own app with the same top bar as CatalogPortalApp and CatalogExplorerApp: the same tabs, the same
 * rules for who sees which, and the same user menu. Use it for pages the templates don't cover, such as a form to add
 * data, so every page of the site shares one header.
 */
export function SitePage({ title, subtitle, logo, portalHref, mapHref, portal, section, links, actions, children, ...data }: SitePageProps): ReactElement {
  const page = (
    <SitePageBody title={title} subtitle={subtitle} logo={logo} portalHref={portalHref} mapHref={mapHref} section={section} links={links} actions={actions}>
      {children}
    </SitePageBody>
  );
  return <AppProviders {...data}>{portal ? <PortalProvider adapter={portal}>{page}</PortalProvider> : page}</AppProviders>;
}

function SitePageBody({
  title,
  subtitle,
  logo,
  portalHref,
  mapHref,
  section,
  links,
  actions,
  children,
}: Pick<SitePageProps, "title" | "subtitle" | "logo" | "portalHref" | "mapHref" | "section" | "links" | "actions" | "children">) {
  const tabs = useSiteLinks({ portalHref, mapHref, inside: section, links });
  return (
    <div className="rgl-portal">
      <SiteBar title={title} subtitle={subtitle} logo={logo} links={tabs} actions={actions} />
      <main className="rgl-portal__main">{children}</main>
    </div>
  );
}
