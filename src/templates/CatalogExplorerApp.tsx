import { useCallback, useMemo, type ReactElement, type ReactNode } from "react";
import { viewerConfig, type ViewerTool } from "../catalog/viewer";
import { Bookmark, Download, Filter, Info, Layers, LayoutList, ListTree, Map as MapIcon, Ruler, Save, Share2 } from "lucide-react";
import { CatalogBrowser } from "../components/CatalogBrowser";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CatalogLayers } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { usePortolan } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { ActionPanels, ActionPanelsPlaceholder, type ActionItem } from "../layout/ActionBar";
import { MapOverlay } from "../layout/MapOverlay";
import { Shell } from "../layout/Shell";
import { CatalogTimeSlider } from "../components/TimeSlider";
import { HoverInfo } from "../components/HoverInfo";
import { MapLoading } from "../components/MapLoading";
import { AppHeader, AppProviders, SiteBar, SiteBasemaps, type AppBaseProps, type SiteLink } from "./AppFrame";
import { useSiteNav } from "./site";
import { PortalProvider, useOptionalPortal } from "../portal/PortalContext";
import type { PortalAdapter } from "../portal/types";
import { BasemapGallery, type BasemapOption } from "../tools/BasemapGallery";
import { useSiteFeatured } from "../portal/brand";
import { Bookmarks, type Bookmark as BookmarkT } from "../tools/Bookmarks";
import { Coordinates } from "../tools/Coordinates";
import { LayerList } from "../tools/LayerList";
import { Measure } from "../tools/Measure";
import { SharePanel } from "../tools/SharePanel";
import { UrlStateSync } from "../tools/ShareLink";
import type { WebMapRecord } from "../catalog/webmap";
import { Notice } from "../layout/feedback";
import { ToastProvider } from "../ui/Toast";
import { EmptyState } from "../ui/Skeleton";
import { WebMapSavePanel, WebMapTitle } from "../webmap/SaveMap";
import { useWebMapSession, WebMapSessionProvider } from "../webmap/session";
import { MapLayersPanel } from "../webmap/AddData";
import { useT } from "../i18n/I18n";

export interface CatalogExplorerAppProps extends AppBaseProps {
  /** Collections shown at start, in draw order (bottom first). Default: the catalog's `"regolith:viewer".visible`. */
  initialVisible?: string[];
  /** Basemaps offered in the gallery. Default `DEFAULT_BASEMAPS`. */
  basemaps?: BasemapOption[];
  /** Fixed places in the Bookmarks panel. Default: the catalog's `"regolith:viewer".bookmarks`. */
  bookmarks?: BookmarkT[];
  /**
   * Built-in tool panels, in order: catalog (the Data panel), legend, layers, details, filter, downloads, bookmarks,
   * basemap, measure. Default: the catalog's `"regolith:viewer".tools`, else all of them.
   */
  tools?: ViewerTool[];
  /**
   * What the Share tool offers: `export` (download the map as an image) and `share` (copy a link to this view).
   * Default: the catalog's `"regolith:viewer".header`, else both. With both off and no `embedUrl`, there is no Share tool.
   */
  headerActions?: { export?: boolean; share?: boolean };
  /** Collections the Layers panel offers to switch on, for apps without the Data panel. Default: `"regolith:viewer".layers`. */
  layerChoices?: string[];
  /** Keep view and layers in the URL. Default true. */
  syncUrl?: boolean;
  /** Your embed page (an `EmbedMapApp`). When set, the Share tool has an Embed button with code for other sites. */
  embedUrl?: string;
  /** Extra tool panels added to the action bar. */
  extraTools?: ActionItem[];
  /** Show a feature's name and value next to the mouse (HoverInfo). Default true. */
  hoverInfo?: boolean;
  /**
   * Where the portal (CatalogPortalApp) is, e.g. "./portal.html". The map then has the portal's top bar without its
   * page tabs: the site's name (a link to the portal's first page), the map's title and the same user menu. Pass the same `portal`, `auth`, `home`, `notificationsHref` and
   * `settingsHref` as the portal.
   */
  portalHref?: string;
  /** The portal opens on its Home page (its `home` prop): the site name leads there. */
  home?: boolean;
  /**
   * With `portalHref`, this page has the portal's tabs: Catalog, then Map, marked as the page you are on (beside a
   * saved map it leads to a new one instead). Default true; `false` leaves both out, as on the portal.
   */
  mapTab?: boolean;
  /** Your notifications page, for the user menu. */
  notificationsHref?: string;
  /** Your own settings page, instead of the portal's. */
  settingsHref?: string;
  /**
   * More tabs for the top bar, after Catalog and Map. With `links` or `portalHref` the map has the full-width top bar;
   * with neither, the compact app header.
   */
  links?: SiteLink[];
  /**
   * Make this a map viewer: it opens a web map (or a new, empty one) instead of the catalog's default layers, and,
   * with `webMaps`, people can save it. Default: on when `webMaps` is given.
   */
  mapViewer?: boolean;
  /**
   * The web map to open: a catalog map's id (`"regolith:webmaps"`) or a saved map's. Default: `?webmap=<id>` in the
   * page URL, else a new map.
   */
  webMap?: string | null;
  /**
   * The portal backend: the bar shows the same tabs and user menu as the portal for this person's role, and Save shows
   * only for people whose role has `content:create`.
   */
  portal?: PortalAdapter;
  /** Where "New map" goes. Default: this page without `?webmap`. */
  newMapHref?: string;
  /** Called after a map is saved. By default the page URL gets the new map's `?webmap=<id>`. */
  onMapSaved?: (record: WebMapRecord, created: boolean) => void;
}

function LayerDetails() {
  const t = useT();
  const { visible, getCollection } = usePortolan();
  if (visible.length === 0) return <EmptyState compact icon={<Info size={22} />} heading={t("legend.empty")} headingLevel={3} />;
  return <div className="rgl-stack">{[...visible].reverse().map((id) => (getCollection(id) ? <CollectionInfo key={id} collectionId={id} /> : null))}</div>;
}

// The bar reads top to bottom: the map's own panels, then tools that work on it, then Download, Share and Save at the bottom.
const VIEWER_TOOLS_DEFAULT: ViewerTool[] = ["layers", "basemap", "legend", "bookmarks", "filter", "measure", "details", "downloads"];
const ALL_TOOLS: ViewerTool[] = ["catalog", "layers", "basemap", "legend", "bookmarks", "filter", "measure", "details", "downloads"];
const TOOL_GROUP: Record<ViewerTool, "map" | "tools" | "end"> = {
  catalog: "map",
  layers: "map",
  basemap: "map",
  legend: "map",
  bookmarks: "map",
  filter: "tools",
  measure: "tools",
  details: "tools",
  downloads: "end",
};
const GROUP_RANK = { map: 0, tools: 1, end: 2 };

/**
 * A complete catalog explorer: an action bar of tools (catalog, layers, legend, filter, details, downloads,
 * bookmarks, basemap, measure, share) beside the map, with coordinates. One prop to start: the catalog URL.
 * The catalog can choose its opening layers, tools, start view and what Share offers with `"regolith:viewer"`; props win.
 */
export function CatalogExplorerApp({
  title,
  subtitle,
  logo,
  initialVisible,
  basemaps,
  bookmarks,
  tools,
  headerActions,
  layerChoices,
  syncUrl = true,
  embedUrl,
  hoverInfo = true,
  extraTools = [],
  links,
  portalHref,
  home,
  mapTab,
  notificationsHref,
  settingsHref,
  mapViewer,
  webMap,
  portal,
  newMapHref,
  onMapSaved,
  ...data
}: CatalogExplorerAppProps): ReactElement {
  const viewer = mapViewer ?? !!data.webMaps;
  // A map viewer starts from its map, never from the catalog's default layers.
  const explorer = (
    <AppProviders {...data} initialVisible={viewer ? (initialVisible ?? []) : initialVisible} publicBasemaps={basemaps} awaitSiteSettings={!!portal}>
      <SiteBasemaps />
      <MaybeSession on={viewer} id={webMap} syncUrl={syncUrl} onSaved={onMapSaved}>
        <Explorer
          title={title}
          subtitle={subtitle}
          logo={logo}
          bookmarks={bookmarks}
          tools={tools}
          headerActions={headerActions}
          layerChoices={layerChoices}
          syncUrl={syncUrl}
          embedUrl={embedUrl}
          hoverInfo={hoverInfo}
          extraTools={extraTools}
          links={links}
          newMapHref={newMapHref}
          portalHref={portalHref}
          home={home}
          mapTab={mapTab}
          notificationsHref={notificationsHref}
          settingsHref={settingsHref}
        />
      </MaybeSession>
    </AppProviders>
  );
  return portal ? <PortalProvider adapter={portal}>{explorer}</PortalProvider> : explorer;
}

/** The map id in the page URL (`?webmap=<id>`). */
function urlMapId(): string | null {
  if (typeof location === "undefined") return null;
  return new URLSearchParams(location.search).get("webmap") || null;
}

/** This page's URL with another `?webmap` (or none), keeping other parameters and the hash. */
export function webMapPageUrl(id: string | null): string {
  const url = new URL(location.href);
  if (id) url.searchParams.set("webmap", id);
  else url.searchParams.delete("webmap");
  return url.pathname + url.search + url.hash;
}

function MaybeSession({
  on,
  id,
  syncUrl,
  onSaved,
  children,
}: {
  on: boolean;
  id: string | null | undefined;
  syncUrl: boolean;
  onSaved?: (record: WebMapRecord, created: boolean) => void;
  children: ReactNode;
}) {
  const start = useMemo(() => (id === undefined ? urlMapId() : id), [id]);
  const saved = useCallback(
    (record: WebMapRecord, created: boolean) => {
      if (onSaved) onSaved(record, created);
      else if (created && syncUrl) {
        try {
          history.replaceState(history.state, "", webMapPageUrl(record.id));
        } catch {
          // Not allowed here: the map is saved, only the address bar is behind.
        }
      }
    },
    [onSaved, syncUrl],
  );
  if (!on) return <>{children}</>;
  return (
    <ToastProvider>
      <WebMapSessionProvider id={start} onSaved={saved}>
        {children}
      </WebMapSessionProvider>
    </ToastProvider>
  );
}

function Explorer({
  title,
  subtitle,
  logo,
  bookmarks,
  tools,
  headerActions,
  layerChoices,
  syncUrl,
  embedUrl,
  hoverInfo,
  extraTools,
  links,
  newMapHref,
  portalHref,
  home,
  mapTab,
  notificationsHref,
  settingsHref,
}: Omit<CatalogExplorerAppProps, "catalogUrl" | "initialVisible" | "extraTools"> & { syncUrl: boolean; hoverInfo: boolean; extraTools: ActionItem[] }) {
  const t = useT();
  const { catalog, status } = usePortolan();
  const session = useWebMapSession();
  const who = useOptionalPortal();
  const siteMap = useSiteFeatured()?.map;
  // In a map viewer the open map decides layers, tools and bookmarks; the catalog's "regolith:viewer" doesn't.
  const config = session ? { header: viewerConfig(catalog).header, tools: session.saved.tools, bookmarks: session.saved.bookmarks } : viewerConfig(catalog);
  const header = { export: true, share: true, ...config.header, ...headerActions };
  const choices = session ? session.layers : (layerChoices ?? config.layers);
  const panels: Record<ViewerTool, ActionItem> = {
    catalog: { id: "catalog", label: t("item.data"), icon: ListTree, content: <CatalogBrowser showTitle={false} headingLevel={2} /> },
    legend: { id: "legend", label: t("legend.label"), icon: LayoutList, content: <Legend /> },
    layers: { id: "layers", label: t("layers.label"), icon: Layers, content: session ? <MapLayersPanel /> : <LayerList choices={choices} /> },
    details: { id: "details", label: t("item.details"), icon: Info, content: <LayerDetails /> },
    filter: { id: "filter", label: t("app.filter"), icon: Filter, content: <FeatureFilter /> },
    downloads: { id: "downloads", label: t("app.downloads"), icon: Download, content: <DownloadPanel /> },
    bookmarks: { id: "bookmarks", label: t("app.bookmarks"), icon: Bookmark, content: <Bookmarks bookmarks={config.bookmarks ?? bookmarks} /> },
    basemap: { id: "basemap", label: t("basemap.label"), icon: MapIcon, content: <BasemapGallery /> },
    measure: { id: "measure", label: t("measure.label"), icon: Ruler, content: <Measure key={siteMap?.units ?? "metric"} units={siteMap?.units} /> },
  };
  // A map's own tool list wins in a map viewer; elsewhere the app's props win over the catalog.
  // A map viewer opens on the map's own layers, with "Add data" there; the whole catalog isn't on show.
  const chosen = (session ? (config.tools ?? tools ?? VIEWER_TOOLS_DEFAULT) : (tools ?? config.tools)) ?? ALL_TOOLS;
  const mapHome = newMapHref ?? (typeof location === "undefined" ? undefined : webMapPageUrl(null).split("#")[0]);
  // Grouped as the bar shows them (map panels, tools, then Download and Save pinned to the bottom); a catalog's own order
  // is kept inside each group.
  const grouped = [...chosen]
    .sort((a, b) => GROUP_RANK[TOOL_GROUP[a]] - GROUP_RANK[TOOL_GROUP[b]])
    .map((t): ActionItem => ({ ...panels[t], group: TOOL_GROUP[t], end: TOOL_GROUP[t] === "end" }));
  // Share (a link to this view, the map as an image, embed code) is a tool like the others, so the header carries only
  // what belongs to the site: its name, the language and the person.
  const shareLink = syncUrl && header.share;
  const share: ActionItem[] =
    header.export || shareLink || embedUrl
      ? [
          {
            id: "share",
            label: t("app.share"),
            icon: Share2,
            content: <SharePanel link={shareLink} image={header.export} embedUrl={embedUrl} />,
            group: "end",
            end: true,
          },
        ]
      : [];
  // Save is for people who may save: a map of their own, or a new one. Nobody else is shown a tool they can't use.
  const save: ActionItem[] =
    session && (session.canSave || session.canCreate)
      ? [{ id: "save", label: t("form.save"), icon: Save, content: <WebMapSavePanel newMapHref={mapHome} />, group: "end", end: true }]
      : [];
  const items = [...grouped.filter((i) => !i.end), ...extraTools, ...grouped.filter((i) => i.end), ...share, ...save];
  // Five tabs fit a phone, so short sets skip the More menu.
  // Wait for the catalog before drawing the bar, so a catalog that trims the tools never flashes the full set; the key
  // re-opens the first panel if the set changes.
  // Meanwhile a placeholder keeps the bar's (and the first panel's) place, so the map doesn't shift when it arrives.
  // A map viewer also waits to know who is looking, since that decides whether Save is in the bar.
  const bar =
    (status === "loading" && !tools) || session?.status === "loading" || (session && who && who.self === undefined) ? (
      <ActionPanelsPlaceholder />
    ) : (
      <ActionPanels
        key={items.map((i) => i.id).join()}
        items={items}
        label={t("app.mapTools")}
        primary={items.length <= 5 ? items.length : 3}
        // Phones start with every panel closed (ActionPanels' own default); wide screens open the first panel, Layers.
      />
    );
  const here = typeof location === "undefined" ? "./" : location.pathname + location.search;
  // The Map tab is the open workspace. This page is it, unless a saved map is open: then the tab leads to a new map
  // and isn't marked, because a saved map is its author's, not the workspace.
  const savedMap = !!session?.id;
  const nav = useSiteNav({
    portalHref,
    home,
    notificationsHref,
    settingsHref,
    mapHref: portalHref !== undefined ? (savedMap ? (mapHome ?? here) : here) : undefined,
    mapTab,
    current: savedMap ? null : "map",
    links,
  });
  // URL state is restored after the map opens, so a shared link's view and layers win over the map's own.
  const urlSync = syncUrl && (!session || session.status === "ready") ? <UrlStateSync /> : null;
  return (
    <Shell
      header={
        links || portalHref !== undefined ? (
          <SiteBar
            title={title}
            subtitle={subtitle}
            logo={logo}
            // The same tabs as the portal, so the way back to the catalog is in the same place on every page. Without
            // the Map tab a map is a full-screen app: just the site's name (a link Home), the map's title and the user.
            links={mapTab === false ? (links ?? []) : nav.links}
            menu={nav.menu}
            homeLink={nav.homeLink}
            signOut={nav.signOut}
            center={session ? <WebMapTitle /> : undefined}
            fluid
          />
        ) : (
          <AppHeader title={title} subtitle={subtitle} logo={logo} actions={session ? <WebMapTitle /> : undefined} />
        )
      }
      start={bar}
      bottom={<CatalogTimeSlider />}
    >
      {/* Outside the map, which renders its children only once the basemap has loaded: links restore layers at once. */}
      {urlSync}
      <Map label={t("app.catalogMap")}>
        <CatalogLayers />
        <FeatureInfo />
        <MapLoading />
        {hoverInfo ? <HoverInfo /> : null}
        <MapOverlay position="bottom-right" card={false}>
          <Coordinates />
        </MapOverlay>
        {session && (session.status === "missing" || session.status === "error") ? (
          <MapOverlay position="top-left">
            <Notice kind={session.status === "error" ? "error" : "warning"} title={session.status === "error" ? t("app.mapOpenFailed") : t("app.mapNotFound")}>
              <p>{session.status === "error" ? session.error : t("app.mapNotFoundText")}</p>
            </Notice>
          </MapOverlay>
        ) : session && session.missing.length && session.canSave ? (
          <MapOverlay position="top-left">
            <Notice kind="warning" title={t("app.layersMissing", { n: session.missing.length })}>
              <p>{t("app.theCatalogNoLonger")}</p>
            </Notice>
          </MapOverlay>
        ) : null}
      </Map>
    </Shell>
  );
}
