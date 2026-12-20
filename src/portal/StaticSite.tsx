import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from "react";
import { siteFeatured, type SiteContent } from "../catalog/siteContent";
import { viewerConfig } from "../catalog/viewer";
import { usePortolan } from "../context/PortolanContext";
import type { FeaturedContent } from "./types";

const StaticSiteContext = createContext<FeaturedContent | null>(null);

/**
 * Site settings for an app without a portal backend: the catalog's `"regolith:viewer".site`, overridden key by key by
 * `site`. Where a portal is present its own settings are used instead. Render inside PortolanProvider (the templates do).
 */
export function StaticSiteProvider({ site, children }: { site?: SiteContent; children: ReactNode }): ReactElement {
  const { catalog } = usePortolan();
  const fromCatalog = useMemo(() => viewerConfig(catalog).site, [catalog]);
  // A banner written in the app's settings is on unless it says otherwise, as one in the catalog is.
  const own = useMemo(() => (site?.banner ? { ...site, banner: { enabled: true, ...site.banner } } : site), [site]);
  const value = useMemo(() => siteFeatured(fromCatalog, own), [fromCatalog, own]);
  return <StaticSiteContext.Provider value={value}>{children}</StaticSiteContext.Provider>;
}

/** The site settings from props or the catalog, as the portal's featured record; null when there are none. */
export function useStaticSite(): FeaturedContent | null {
  return useContext(StaticSiteContext);
}
