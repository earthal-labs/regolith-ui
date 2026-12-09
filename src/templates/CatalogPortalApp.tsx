import { ArrowLeft } from "lucide-react";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { usePortolan } from "../context/PortolanContext";
import { DataCatalog } from "../discovery/DataCatalog";
import { ItemDetails } from "../data/ItemDetails";
import { MapOverlay } from "../layout/MapOverlay";
import { Shell } from "../layout/Shell";
import { CapIcon } from "../ui/CapIcon";
import { EmptyState } from "../ui/Skeleton";
import { useAuth } from "../auth/AuthContext";
import { UserMenu } from "../auth/components";
import { safeHref } from "../catalog/url";
import { CatalogUpdateNotice } from "../components/CatalogUpdateNotice";
import { AppHeader, AppProviders, type AppBaseProps } from "./AppFrame";

export interface CatalogPortalAppProps extends AppBaseProps {
  /** Open on this collection's item page instead of the gallery. */
  initialItem?: string;
  /**
   * Keep the page in the URL hash (#item=<id>, #map=<id>) so links work and the browser's Back button
   * moves between pages. Default true.
   */
  syncUrl?: boolean;
  /**
   * More tabs in the portal's top bar, after "Datasets": other pages of your app, such as `{ label: "Map", href: "./" }`.
   * Plain links, so they work without this app.
   */
  links?: { label: string; href: string }[];
}

function viewFromHash(hash: string): View | null {
  const m = /^#(item|map)=(.+)$/.exec(hash);
  if (!m) return null;
  return { page: m[1] as "item" | "map", id: decodeURIComponent(m[2]!) };
}

function urlFor(view: View): string {
  return view.page === "gallery" ? location.pathname + location.search : `#${view.page}=${encodeURIComponent(view.id)}`;
}

type View = { page: "gallery" } | { page: "item"; id: string } | { page: "map"; id: string };

function Portal({
  title,
  subtitle,
  logo,
  initialItem,
  syncUrl = true,
  links = [],
}: Pick<CatalogPortalAppProps, "title" | "subtitle" | "logo" | "initialItem" | "syncUrl" | "links">) {
  const { setVisible, visible, getCollection, status } = usePortolan();
  const [view, setView] = useState<View>(
    () =>
      (syncUrl && typeof location !== "undefined" ? viewFromHash(location.hash) : null) ??
      (initialItem ? { page: "item", id: initialItem } : { page: "gallery" }),
  );

  // Show only the chosen collection on the map page.
  const mapId = view.page === "map" ? view.id : null;
  useEffect(() => {
    if (!mapId) return;
    visible.filter((v) => v !== mapId).forEach((v) => setVisible(v, false));
    if (!visible.includes(mapId)) setVisible(mapId, true);
  }, [mapId, visible, setVisible]);

  useEffect(() => {
    if (!syncUrl) return;
    const onPop = () => setView(viewFromHash(location.hash) ?? { page: "gallery" });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [syncUrl]);

  const go = (next: View) => {
    setView(next);
    if (syncUrl) {
      try {
        history.pushState(null, "", urlFor(next));
      } catch {
        // The browser refused (rate limit or sandbox); the page still changes.
      }
    }
    window.scrollTo?.(0, 0);
  };
  // The way back sits with the content it leaves: above the item page, and in the header on the full-screen map.
  const back = (label: string, next: View, className = "rgl-button rgl-button--quiet") => (
    <button type="button" className={className} onClick={() => go(next)}>
      <CapIcon>
        <ArrowLeft size={16} aria-hidden="true" />
      </CapIcon>
      <span className="rgl-trim">{label}</span>
    </button>
  );
  const header = (
    // The full-screen map keeps the compact app header.
    <AppHeader title={title} subtitle={subtitle} logo={logo} actions={view.page === "map" ? back("Item details", { page: "item", id: view.id }) : null} />
  );

  if (view.page === "map") {
    return (
      <Shell header={header}>
        <Map label="Dataset map" bounds={getCollection(view.id)?.bbox}>
          <CollectionLayer collectionId={view.id} />
          <FeatureInfo />
          <MapOverlay position="top-left">
            <Legend headingLevel={2} />
          </MapOverlay>
        </Map>
      </Shell>
    );
  }
  return (
    <div className="rgl-portal">
      <PortalBar title={title} subtitle={subtitle} logo={logo} links={links} onHome={view.page === "gallery" ? undefined : () => go({ page: "gallery" })} />
      <main className={view.page === "gallery" ? "rgl-portal__main rgl-portal__main--catalog" : "rgl-portal__main"}>
        {view.page === "gallery" ? (
          <DataCatalog hero={{ title: "Find data", headingLevel: 1 }} onOpen={(c) => go({ page: "item", id: c.id })} />
        ) : (
          <>
            {back("All datasets", { page: "gallery" }, "rgl-portal__back")}
            {getCollection(view.id) ? (
              <ItemDetails collectionId={view.id} headingLevel={1} onOpenInMap={() => go({ page: "map", id: view.id })} />
            ) : status === "ready" ? (
              // Missing, or one the user can't open: the same answer, so a link gives nothing away.
              <EmptyState heading="Dataset not found" headingLevel={2}>
                It may have moved, or the link may be wrong.
              </EmptyState>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

/**
 * A data portal: the catalog as a searchable marketplace (filters, cards, sort), an item page for each (overview, fields, data, files,
 * and URLs for desktop GIS), and a map view. The pattern for publishing a catalog to the public.
 */
export function CatalogPortalApp({ title, subtitle, logo, initialItem, syncUrl, links, ...data }: CatalogPortalAppProps) {
  return (
    <AppProviders {...data}>
      <Portal title={title} subtitle={subtitle} logo={logo} initialItem={initialItem} syncUrl={syncUrl} links={links} />
    </AppProviders>
  );
}

/**
 * The portal's top bar, after ArcGIS Online: the site's name, then tabs ("Datasets" and your links), with the catalog
 * update notice and sign-in on the right. One line, the full width, its content on the page's container.
 */
function PortalBar({
  title,
  subtitle,
  logo,
  links,
  onHome,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  links: { label: string; href: string }[];
  /** Back to the catalog; undefined when already there. */
  onHome?: () => void;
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
        <nav className="rgl-portalbar__nav" aria-label="Site">
          <ul className="rgl-portalbar__tabs">
            <li>
              {onHome ? (
                <a
                  className="rgl-portalbar__tab"
                  // Item pages belong to Datasets: the tab stays marked, and takes you back to the list.
                  aria-current="true"
                  href={typeof location === "undefined" ? "#" : location.pathname + location.search}
                  onClick={(e) => {
                    e.preventDefault();
                    onHome();
                  }}
                >
                  <span className="rgl-trim">Datasets</span>
                </a>
              ) : (
                <a className="rgl-portalbar__tab" aria-current="page" href={typeof location === "undefined" ? "#" : location.pathname + location.search}>
                  <span className="rgl-trim">Datasets</span>
                </a>
              )}
            </li>
            {links.map((l) => (
              <li key={l.href + l.label}>
                <a className="rgl-portalbar__tab" href={safeHref(l.href)}>
                  <span className="rgl-trim">{l.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="rgl-portalbar__actions">
          <CatalogUpdateNotice variant="inline" />
          {auth ? <UserMenu /> : null}
        </div>
      </div>
    </header>
  );
}
