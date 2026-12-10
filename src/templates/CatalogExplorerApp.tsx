import type { ReactElement } from "react";
import { viewerConfig, type ViewerTool } from "../catalog/viewer";
import { Bookmark, Download, Filter, Info, Layers, ListTree, Map as MapIcon, Ruler, SwatchBook } from "lucide-react";
import { CatalogBrowser } from "../components/CatalogBrowser";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CatalogLayers } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { usePortolan } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { ActionPanels, type ActionItem } from "../layout/ActionBar";
import { MapOverlay } from "../layout/MapOverlay";
import { Shell } from "../layout/Shell";
import { CatalogTimeSlider } from "../components/TimeSlider";
import { HoverInfo } from "../components/HoverInfo";
import { MapLoading } from "../components/MapLoading";
import { AppHeader, AppProviders, SiteBar, type AppBaseProps, type SiteLink } from "./AppFrame";
import { useSiteNav } from "./site";
import { PortalProvider } from "../portal/PortalContext";
import type { PortalAdapter } from "../portal/types";
import { BasemapGallery, type BasemapOption } from "../tools/BasemapGallery";
import { Bookmarks, type Bookmark as BookmarkT } from "../tools/Bookmarks";
import { Coordinates } from "../tools/Coordinates";
import { ExportImage } from "../tools/ExportImage";
import { LayerList } from "../tools/LayerList";
import { Measure } from "../tools/Measure";
import { ShareButton, UrlStateSync } from "../tools/ShareLink";

export interface CatalogExplorerAppProps extends AppBaseProps {
  /** Collections shown at start, in draw order (bottom first). Default: the catalog's `"regolith:viewer".visible`. */
  initialVisible?: string[];
  basemaps?: BasemapOption[];
  /** Fixed places in the Bookmarks panel. Default: the catalog's `"regolith:viewer".bookmarks`. */
  bookmarks?: BookmarkT[];
  /**
   * Built-in tool panels, in order: catalog (the Data panel), legend, layers, details, filter, downloads, bookmarks,
   * basemap, measure. Default: the catalog's `"regolith:viewer".tools`, else all of them.
   */
  tools?: ViewerTool[];
  /** Header buttons. Default: the catalog's `"regolith:viewer".header`, else both shown. */
  headerActions?: { export?: boolean; share?: boolean };
  /** Collections the Layers panel offers to switch on, for apps without the Data panel. Default: `"regolith:viewer".layers`. */
  layerChoices?: string[];
  /** Keep view and layers in the URL. Default true. */
  syncUrl?: boolean;
  /** Extra tool panels added to the action bar. */
  extraTools?: ActionItem[];
  /** Show a feature's name and value next to the mouse (HoverInfo). Default true. */
  hoverInfo?: boolean;
  /**
   * Where the portal (CatalogPortalApp) is, e.g. "./portal.html". The map then has the portal's top bar with the same
   * tabs (Home, Datasets, Map) and user menu. Pass the same `portal`, `auth`, `home`, `notificationsHref` and
   * `settingsHref` as the portal.
   */
  portalHref?: string;
  /** The portal opens on its Home page (its `home` prop): adds the Home tab. */
  home?: boolean;
  /** Your notifications page, for the user menu. */
  notificationsHref?: string;
  /** Your own settings page, instead of the portal's. */
  settingsHref?: string;
  /** The portal backend, so the bar shows the same tabs as the portal for this person's role. */
  portal?: PortalAdapter;
  /**
   * More tabs in the top bar, after the built-in ones. With `links` or `portalHref` the map has the full-width top bar;
   * with neither, the compact app header.
   */
  links?: SiteLink[];
}

function LayerDetails() {
  const { visible, getCollection } = usePortolan();
  if (visible.length === 0) return <p className="rgl-muted">Turn on a layer to see its details.</p>;
  return <div className="rgl-stack">{[...visible].reverse().map((id) => (getCollection(id) ? <CollectionInfo key={id} collectionId={id} /> : null))}</div>;
}

const ALL_TOOLS: ViewerTool[] = ["catalog", "legend", "layers", "details", "filter", "downloads", "bookmarks", "basemap", "measure"];

/**
 * A complete catalog explorer: an action bar of tools (catalog, layers, legend, filter, details, downloads,
 * bookmarks, basemap, measure) beside the map, with coordinates, export and share. One prop to start: the catalog URL.
 * The catalog can choose its opening layers, tools and header buttons with `"regolith:viewer"`; props win.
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
  hoverInfo = true,
  extraTools = [],
  links,
  portalHref,
  home,
  notificationsHref,
  settingsHref,
  portal,
  ...data
}: CatalogExplorerAppProps): ReactElement {
  const explorer = (
    <Explorer
      title={title}
      subtitle={subtitle}
      logo={logo}
      basemaps={basemaps}
      bookmarks={bookmarks}
      tools={tools}
      headerActions={headerActions}
      layerChoices={layerChoices}
      syncUrl={syncUrl}
      hoverInfo={hoverInfo}
      extraTools={extraTools}
      links={links}
      portalHref={portalHref}
      home={home}
      notificationsHref={notificationsHref}
      settingsHref={settingsHref}
    />
  );
  return (
    <AppProviders {...data} initialVisible={initialVisible}>
      {portal ? <PortalProvider adapter={portal}>{explorer}</PortalProvider> : explorer}
    </AppProviders>
  );
}

function Explorer({
  title,
  subtitle,
  logo,
  basemaps,
  bookmarks,
  tools,
  headerActions,
  layerChoices,
  syncUrl,
  hoverInfo,
  extraTools,
  links,
  portalHref,
  home,
  notificationsHref,
  settingsHref,
}: Omit<CatalogExplorerAppProps, "catalogUrl" | "initialVisible" | "extraTools" | "portal"> & {
  syncUrl: boolean;
  hoverInfo: boolean;
  extraTools: ActionItem[];
}) {
  const { catalog, status } = usePortolan();
  const config = viewerConfig(catalog);
  const header = { export: true, share: true, ...config.header, ...headerActions };
  const choices = layerChoices ?? config.layers;
  const panels: Record<ViewerTool, ActionItem> = {
    catalog: { id: "catalog", label: "Data", icon: ListTree, content: <CatalogBrowser showTitle={false} headingLevel={2} /> },
    legend: { id: "legend", label: "Legend", icon: SwatchBook, content: <Legend /> },
    layers: { id: "layers", label: "Layers", icon: Layers, content: <LayerList choices={choices} /> },
    details: { id: "details", label: "Details", icon: Info, content: <LayerDetails /> },
    filter: { id: "filter", label: "Filter", icon: Filter, content: <FeatureFilter /> },
    downloads: { id: "downloads", label: "Downloads", icon: Download, content: <DownloadPanel />, description: "Files for what's in view." },
    bookmarks: { id: "bookmarks", label: "Bookmarks", icon: Bookmark, content: <Bookmarks bookmarks={bookmarks ?? config.bookmarks} /> },
    basemap: { id: "basemap", label: "Basemap", icon: MapIcon, content: <BasemapGallery options={basemaps} /> },
    measure: { id: "measure", label: "Measure", icon: Ruler, content: <Measure /> },
  };
  const chosen = tools ?? config.tools ?? ALL_TOOLS;
  const items = [...chosen.map((t) => panels[t]), ...extraTools];
  // Five tabs fit a phone, so short sets skip the More menu.
  // Wait for the catalog before drawing the bar, so a catalog that trims the tools never flashes the full set; the key
  // re-opens the first panel if the set changes.
  const bar =
    status === "loading" && !tools ? null : (
      <ActionPanels key={items.map((i) => i.id).join()} items={items} label="Map tools" primary={items.length <= 5 ? items.length : 3} />
    );
  const actions =
    header.export || (syncUrl && header.share) ? (
      <>
        {header.export ? <ExportImage label="Export" /> : null}
        {syncUrl && header.share ? <ShareButton label="Share" /> : null}
      </>
    ) : undefined;
  const here = typeof location === "undefined" ? "./" : location.pathname + location.search;
  const nav = useSiteNav({ portalHref, home, notificationsHref, settingsHref, mapHref: portalHref !== undefined ? here : undefined, current: "map", links });
  return (
    <Shell
      header={
        links || portalHref !== undefined ? (
          <SiteBar title={title} subtitle={subtitle} logo={logo} links={nav.links} menu={nav.menu} actions={actions} />
        ) : (
          <AppHeader title={title} subtitle={subtitle} logo={logo} actions={actions} />
        )
      }
      start={bar}
      bottom={<CatalogTimeSlider />}
    >
      {/* Outside the map, which renders its children only once the basemap has loaded: links restore layers at once. */}
      {syncUrl ? <UrlStateSync /> : null}
      <Map label="Catalog map">
        <CatalogLayers />
        <FeatureInfo />
        <MapLoading />
        {hoverInfo ? <HoverInfo /> : null}
        <MapOverlay position="bottom-right" card={false}>
          <Coordinates />
        </MapOverlay>
      </Map>
    </Shell>
  );
}
