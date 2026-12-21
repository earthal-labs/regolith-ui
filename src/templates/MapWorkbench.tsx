// The map and its tools, as CatalogExplorerApp and the portal's map page draw them: one piece, so a map looks and works
// the same wherever it opens. It has two modes. The workspace is where a map is made: Add data, rename, restyle, Save.
// A view-only map (a saved web map, a dataset on its own) is its author's: the layers, styles, view and tools they chose,
// with nothing that changes it, and a link to the workspace for whoever wants to.
import { Bookmark, Download, Filter, Info, Layers, LayoutList, ListTree, Map as MapIcon, MapPlus, Pencil, Ruler, Save, Share2 } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { viewerConfig, type ViewerTool } from "../catalog/viewer";
import { CatalogBrowser } from "../components/CatalogBrowser";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { HoverInfo } from "../components/HoverInfo";
import { CatalogLayers } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { MapLoading } from "../components/MapLoading";
import { MapProblems } from "../components/MapProblems";
import { CatalogTimeSlider } from "../components/TimeSlider";
import { usePortolan } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { useT } from "../i18n/I18n";
import { ActionPanels, ActionPanelsPlaceholder, type ActionItem } from "../layout/ActionBar";
import { Notice } from "../layout/feedback";
import { MapOverlay } from "../layout/MapOverlay";
import { Shell } from "../layout/Shell";
import { useSiteFeatured } from "../portal/brand";
import { useOptionalPortal } from "../portal/PortalContext";
import { BasemapGallery } from "../tools/BasemapGallery";
import { Bookmarks, type Bookmark as BookmarkT } from "../tools/Bookmarks";
import { Coordinates } from "../tools/Coordinates";
import { LayerList } from "../tools/LayerList";
import { Measure } from "../tools/Measure";
import { UrlStateSync } from "../tools/ShareLink";
import { SharePanel } from "../tools/SharePanel";
import { EmptyState } from "../ui/Skeleton";
import { MapLayersPanel } from "../webmap/AddData";
import { WebMapSavePanel } from "../webmap/SaveMap";
import { useWebMapSession } from "../webmap/session";

export interface MapWorkbenchProps {
  /** The page's header: the site bar, or the compact app header. */
  header: ReactNode;
  /** Fixed places in the Bookmarks panel, where the open map has none of its own. */
  bookmarks?: BookmarkT[];
  /** The tool panels, in order, where the open map doesn't choose its own. */
  tools?: ViewerTool[];
  /** What the Share tool offers: the map as an image, a link to this view. */
  headerActions?: { export?: boolean; share?: boolean };
  /** Collections the Layers panel offers to switch on, for a map without a web map open. */
  layerChoices?: string[];
  /** Keep view and layers in the URL. */
  syncUrl: boolean;
  /** Offer "Copy link" in the Share tool. Default: `syncUrl`. */
  shareLink?: boolean;
  /** The address "Copy link" hands out. Default: the page's own. */
  shareUrl?: () => string;
  /** An embed page: the Share tool gets an Embed button. */
  embedUrl?: string;
  /** Show a feature's name and value next to the mouse. */
  hoverInfo: boolean;
  /** Extra tool panels. */
  extraTools?: ActionItem[];
  /** Where "New map" goes. */
  newMapHref?: string;
  /** Where the saved map opens to look at: the workspace's Save panel links to it. */
  viewHref?: string;
  /**
   * Where the open map can be changed: the Map workspace with it loaded. A view-only map then has Edit (for people who
   * may save it) or Open in Map (for everyone else, who get a copy to explore).
   */
  workspaceHref?: string;
}

function LayerDetails() {
  const t = useT();
  const { visible, getCollection } = usePortolan();
  if (visible.length === 0) return <EmptyState compact icon={<Info size={22} />} heading={t("legend.empty")} headingLevel={3} />;
  return <div className="rgl-stack">{[...visible].reverse().map((id) => (getCollection(id) ? <CollectionInfo key={id} collectionId={id} /> : null))}</div>;
}

// The bar reads top to bottom: the map's own panels, then tools that work on it, then Download, Share and Save at the bottom.
const WORKSPACE_TOOLS: ViewerTool[] = ["layers", "basemap", "legend", "bookmarks", "filter", "measure", "details", "downloads"];
// A map open to look at starts with what explains it, the legend, and has no Data panel: its layers are its author's.
const VIEW_TOOLS: ViewerTool[] = ["legend", "layers", "basemap", "bookmarks", "filter", "measure", "details", "downloads"];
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

/** The map with its tool bar, time slider and coordinates, under the header it is given. Inside the app's providers. */
export function MapWorkbench({
  header,
  bookmarks,
  tools,
  headerActions,
  layerChoices,
  syncUrl,
  shareLink: shareLinkGiven,
  shareUrl,
  embedUrl,
  hoverInfo,
  extraTools = [],
  newMapHref,
  viewHref,
  workspaceHref,
}: MapWorkbenchProps): ReactElement {
  const t = useT();
  const { catalog, status } = usePortolan();
  const session = useWebMapSession();
  const who = useOptionalPortal();
  const siteMap = useSiteFeatured()?.map;
  const viewOnly = !!session?.viewOnly;
  // With a web map open, the map decides layers and bookmarks; the catalog's "regolith:viewer" doesn't. Its tool list
  // is what its author chose for the people who look at it: in the workspace every tool is there to make the map with.
  const config = session ? { header: viewerConfig(catalog).header, tools: session.saved.tools, bookmarks: session.saved.bookmarks } : viewerConfig(catalog);
  const share = { export: true, share: true, ...config.header, ...headerActions };
  const choices = session ? session.layers : (layerChoices ?? config.layers);
  const panels: Record<ViewerTool, ActionItem> = {
    catalog: { id: "catalog", label: t("item.data"), icon: ListTree, content: <CatalogBrowser showTitle={false} headingLevel={2} /> },
    legend: { id: "legend", label: t("legend.label"), icon: LayoutList, content: <Legend /> },
    layers: {
      id: "layers",
      label: t("layers.label"),
      icon: Layers,
      content: viewOnly ? (
        // Switch a layer off, see through it, zoom to it: looking, not changing the map.
        <LayerList choices={choices} symbology={false} rename={false} reorder={false} />
      ) : session ? (
        <MapLayersPanel />
      ) : (
        <LayerList choices={choices} />
      ),
    },
    details: { id: "details", label: t("item.details"), icon: Info, content: <LayerDetails /> },
    filter: { id: "filter", label: t("app.filter"), icon: Filter, content: <FeatureFilter /> },
    downloads: { id: "downloads", label: t("app.downloads"), icon: Download, content: <DownloadPanel /> },
    bookmarks: { id: "bookmarks", label: t("app.bookmarks"), icon: Bookmark, content: <Bookmarks bookmarks={config.bookmarks ?? bookmarks} /> },
    basemap: { id: "basemap", label: t("basemap.label"), icon: MapIcon, content: <BasemapGallery /> },
    measure: { id: "measure", label: t("measure.label"), icon: Ruler, content: <Measure key={siteMap?.units ?? "metric"} units={siteMap?.units} /> },
  };
  // A view-only map offers what its author chose; the workspace what the app chose; without a web map the app's props
  // win over the catalog. A web map opens on its own layers: the whole catalog isn't on show beside it.
  const chosen = viewOnly
    ? (config.tools ?? tools ?? VIEW_TOOLS).filter((tool) => tool !== "catalog")
    : session
      ? (tools ?? WORKSPACE_TOOLS)
      : (tools ?? config.tools ?? ALL_TOOLS);
  // Grouped as the bar shows them (map panels, tools, then Download and Save pinned to the bottom); a catalog's own order
  // is kept inside each group.
  const grouped = [...chosen]
    .sort((a, b) => GROUP_RANK[TOOL_GROUP[a]] - GROUP_RANK[TOOL_GROUP[b]])
    .map((tool): ActionItem => ({ ...panels[tool], group: TOOL_GROUP[tool], end: TOOL_GROUP[tool] === "end" }));
  // Share (a link to this view, the map as an image, embed code) is a tool like the others, so the header carries only
  // what belongs to the site: its name, the language and the person.
  const link = (shareLinkGiven ?? syncUrl) && share.share;
  const shareTool: ActionItem[] =
    share.export || link || embedUrl
      ? [
          {
            id: "share",
            label: t("app.share"),
            icon: Share2,
            content: <SharePanel link={link} linkUrl={shareUrl} image={share.export} embedUrl={embedUrl} />,
            group: "end",
            end: true,
          },
        ]
      : [];
  // Save is for people who may save: a map of their own, or a new one. Nobody else is shown a tool they can't use.
  const save: ActionItem[] =
    session && !viewOnly && (session.canSave || session.canCreate)
      ? [{ id: "save", label: t("form.save"), icon: Save, content: <WebMapSavePanel newMapHref={newMapHref} viewHref={viewHref} />, group: "end", end: true }]
      : [];
  // From a view-only map into the workspace: Edit for the people who may save over it, a copy to explore for the rest.
  const editable = !!session?.record && session.canSave;
  const open: ActionItem[] =
    viewOnly && workspaceHref
      ? [
          {
            id: "open",
            label: editable ? t("webmap.edit") : t("webmap.openInMap"),
            icon: editable ? Pencil : MapPlus,
            href: workspaceHref,
            group: "end",
            end: true,
          },
        ]
      : [];
  const items = [...grouped.filter((i) => !i.end), ...extraTools, ...grouped.filter((i) => i.end), ...shareTool, ...save, ...open];
  // Five tabs fit a phone, so short sets skip the More menu.
  // Wait for the catalog before drawing the bar, so a catalog that trims the tools never flashes the full set; the key
  // re-opens the first panel if the set changes.
  // Meanwhile a placeholder keeps the bar's (and the first panel's) place, so the map doesn't shift when it arrives.
  // A web map also waits to know who is looking, since that decides whether Save (or Edit) is in the bar.
  const bar =
    (status === "loading" && !tools) || session?.status === "loading" || (session && who && who.self === undefined) ? (
      <ActionPanelsPlaceholder />
    ) : (
      <ActionPanels
        key={items.map((i) => i.id).join()}
        items={items}
        label={t("app.mapTools")}
        primary={items.length <= 5 ? items.length : 3}
        // Phones start with every panel closed (ActionPanels' own default); wide screens open the first panel.
      />
    );
  // URL state is restored after the map opens, so a shared link's view and layers win over the map's own.
  const urlSync = syncUrl && (!session || session.status === "ready") ? <UrlStateSync /> : null;
  return (
    <Shell header={header} start={bar} bottom={<CatalogTimeSlider />}>
      {/* Outside the map, which renders its children only once the basemap has loaded: links restore layers at once. */}
      {urlSync}
      <Map label={session && session.status === "ready" && viewOnly ? session.saved.title : t("app.catalogMap")}>
        <CatalogLayers />
        <FeatureInfo />
        <MapLoading />
        <MapProblems />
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
        ) : session && session.missing.length && session.canSave && !viewOnly ? (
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
