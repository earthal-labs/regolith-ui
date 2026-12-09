import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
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
import { AppProviders, SiteBar, type AppBaseProps, type SiteLink } from "./AppFrame";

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
  links?: SiteLink[];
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
  const here = typeof location === "undefined" ? "#" : location.pathname + location.search;
  const header = (
    <SiteBar
      title={title}
      subtitle={subtitle}
      logo={logo}
      links={[
        // Item pages and their maps belong to Datasets: the tab stays marked, and takes you back to the list.
        { label: "Datasets", href: here, current: view.page === "gallery" ? true : "section", onClick: () => go({ page: "gallery" }) },
        ...links,
      ]}
      actions={view.page === "map" ? back("Item details", { page: "item", id: view.id }) : null}
    />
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
      {header}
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
