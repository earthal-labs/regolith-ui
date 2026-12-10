import { ArrowLeft, Plus, Share2 } from "lucide-react";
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
import { useSiteLinks, type SiteSection } from "./siteLinks";
import { MyContent } from "../portal/content";
import { FeaturedContent, FeaturedEditor } from "../portal/featured";
import { GroupPage } from "../portal/GroupPage";
import { GroupsBrowser } from "../portal/groups";
import { MembersTable } from "../portal/members";
import { PortalProvider, useOptionalPortal, usePortal, usePortalQuery } from "../portal/PortalContext";
import { canEditItem } from "../portal/privileges";
import { ShareDialog } from "../portal/ShareDialog";
import type { PortalAdapter } from "../portal/types";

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
  /** The map page (CatalogExplorerApp), e.g. "./". Adds the Map tab every page's bar shares. */
  mapHref?: string;
  /**
   * The portal backend (members, groups, sharing, featured content). With it the portal gains Groups, My content and
   * Organization pages, featured rows on the catalog, and Share on item pages for people who may share. Pages a
   * person's role can't use are left out of the bar.
   */
  portal?: PortalAdapter;
  /** Where "Add data" on Datasets and My content goes (e.g. an Add Data wizard). Shown only to roles with content:create. */
  addHref?: string;
}

function viewFromHash(hash: string): View | null {
  const m = /^#(item|map|group)=(.+)$/.exec(hash);
  if (m) return { page: m[1] as "item" | "map" | "group", id: decodeURIComponent(m[2]!) };
  const p = /^#(groups|content|organization)$/.exec(hash);
  return p ? { page: p[1] as "groups" | "content" | "organization" } : null;
}

function urlFor(view: View): string {
  if (view.page === "gallery") return location.pathname + location.search;
  return "id" in view ? `#${view.page}=${encodeURIComponent(view.id)}` : `#${view.page}`;
}

type View =
  | { page: "gallery" }
  | { page: "groups" }
  | { page: "content" }
  | { page: "organization" }
  | { page: "item"; id: string }
  | { page: "map"; id: string }
  | { page: "group"; id: string };

function Portal({
  title,
  subtitle,
  logo,
  initialItem,
  syncUrl = true,
  links = [],
  mapHref,
  addHref,
}: Pick<CatalogPortalAppProps, "title" | "subtitle" | "logo" | "initialItem" | "syncUrl" | "links" | "mapHref" | "addHref">) {
  const { setVisible, visible, getCollection, status } = usePortolan();
  const portal = useOptionalPortal();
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
  const self = portal?.self;
  const showOrg = !!portal && (portal.can("members:view") || portal.can("portal:configure"));
  // Pages for people who can't use them are left out of the bar, and their URLs fall back to the catalog.
  const allowed = (v: View) =>
    v.page === "content" ? !!self : v.page === "organization" ? showOrg : v.page === "groups" || v.page === "group" ? !!portal : true;
  const page: View = allowed(view) || (portal && self === undefined) ? view : { page: "gallery" };
  const sectionOf: Record<View["page"], SiteSection> = {
    gallery: "datasets",
    item: "datasets",
    map: "datasets",
    groups: "groups",
    group: "groups",
    content: "content",
    organization: "organization",
  };
  const exact = page.page === "gallery" || page.page === "groups" || page.page === "content" || page.page === "organization";
  // Item pages and their maps belong to Datasets, a group's page to Groups: the tab stays marked, and leads back.
  const tabs = useSiteLinks({
    portalHref: here,
    mapHref,
    current: exact ? sectionOf[page.page] : undefined,
    inside: exact ? undefined : sectionOf[page.page],
    onNavigate: (s) => go(s === "datasets" ? { page: "gallery" } : { page: s }),
    links,
  });
  const header = (
    <SiteBar
      title={title}
      subtitle={subtitle}
      logo={logo}
      links={tabs}
      actions={page.page === "map" ? back("Item details", { page: "item", id: page.id }) : null}
    />
  );
  const openItem = (c: { id: string }) => go({ page: "item", id: c.id });
  const openGroup = (g: { id: string }) => go({ page: "group", id: g.id });

  if (page.page === "map") {
    return (
      <Shell header={header}>
        <Map label="Dataset map" bounds={getCollection(page.id)?.bbox}>
          <CollectionLayer collectionId={page.id} />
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
      <main className={page.page === "gallery" ? "rgl-portal__main rgl-portal__main--catalog" : "rgl-portal__main"}>
        {page.page === "gallery" ? (
          <DataCatalog
            hero={{ title: "Find data", headingLevel: 1 }}
            onOpen={openItem}
            featured={portal ? <FeaturedContent onOpenItem={openItem} onOpenGroup={openGroup} /> : undefined}
            actions={addHref && portal?.can("content:create") ? <AddDataButton href={addHref} /> : undefined}
          />
        ) : page.page === "groups" ? (
          <>
            <h1 className="rgl-portal__title">Groups</h1>
            <GroupsBrowser onOpenGroup={openGroup} groupHref={(g) => urlFor({ page: "group", id: g.id })} headingLevel={2} />
          </>
        ) : page.page === "group" ? (
          <>
            {back("All groups", { page: "groups" }, "rgl-portal__back")}
            <GroupPage groupId={page.id} onOpenItem={openItem} />
          </>
        ) : page.page === "content" ? (
          <>
            <h1 className="rgl-visually-hidden">My content</h1>
            <MyContent onOpen={openItem} addHref={addHref} headingLevel={2} />
          </>
        ) : page.page === "organization" ? (
          <>
            <h1 className="rgl-portal__title">Organization</h1>
            <div className="rgl-portal__stack">
              <MembersTable headingLevel={2} />
              <FeaturedEditor headingLevel={2} />
            </div>
          </>
        ) : (
          <>
            {back("All datasets", { page: "gallery" }, "rgl-portal__back")}
            {getCollection(page.id) ? (
              <ItemDetails
                collectionId={page.id}
                headingLevel={1}
                onOpenInMap={() => go({ page: "map", id: page.id })}
                actions={portal ? <ShareAction itemId={page.id} title={getCollection(page.id)?.title} /> : undefined}
              />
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
 * and URLs for desktop GIS), and a map page. The pattern for publishing a catalog to the public.
 */
export function CatalogPortalApp({ title, subtitle, logo, initialItem, syncUrl, links, mapHref, portal, addHref, ...data }: CatalogPortalAppProps) {
  const page = (
    <Portal title={title} subtitle={subtitle} logo={logo} initialItem={initialItem} syncUrl={syncUrl} links={links} mapHref={mapHref} addHref={addHref} />
  );
  return <AppProviders {...data}>{portal ? <PortalProvider adapter={portal}>{page}</PortalProvider> : page}</AppProviders>;
}

/** Share on an item page, only for someone who may change the item's sharing. */
function ShareAction({ itemId, title }: { itemId: string; title?: string }) {
  const { self } = usePortal();
  const sharing = usePortalQuery((a) => (self ? a.getSharing(itemId) : Promise.resolve(null)), [itemId, self?.id]);
  const [open, setOpen] = useState(false);
  if (!canEditItem(self, sharing.data)) return null;
  return (
    <>
      <button type="button" className="rgl-button" onClick={() => setOpen(true)}>
        <CapIcon>
          <Share2 size={16} aria-hidden="true" />
        </CapIcon>
        <span className="rgl-trim">Share</span>
      </button>
      <ShareDialog open={open} onClose={() => setOpen(false)} itemId={itemId} itemTitle={title} />
    </>
  );
}

/** "Add data" beside the catalog's results: a link to the app's own add-data page. */
function AddDataButton({ href }: { href: string }) {
  return (
    <a className="rgl-button rgl-button--primary" href={href}>
      <CapIcon>
        <Plus size={16} aria-hidden="true" />
      </CapIcon>
      <span className="rgl-trim">Add data</span>
    </a>
  );
}
