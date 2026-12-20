import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from "react";
import type { ViewerTool } from "../catalog/viewer";
import type { WebMapRecord } from "../catalog/webmap";
import type { ActionItem } from "../layout/ActionBar";
import { PortalProvider } from "../portal/PortalContext";
import type { PortalAdapter } from "../portal/types";
import type { BasemapOption } from "../tools/BasemapGallery";
import type { Bookmark as BookmarkT } from "../tools/Bookmarks";
import { ToastProvider } from "../ui/Toast";
import { WebMapTitle } from "../webmap/SaveMap";
import { useWebMapSession, WebMapSessionProvider } from "../webmap/session";
import { AppHeader, AppProviders, SiteBar, SiteBasemaps, type AppBaseProps, type SiteLink } from "./AppFrame";
import { MapWorkbench, type MapWorkbenchProps } from "./MapWorkbench";
import { useSiteNav } from "./site";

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
   * page URL, else a new map. It opens view-only: its author's layers, styles, view and tools, with Edit (for people
   * who may save it) or Open in Map (a copy to explore) leading to the workspace.
   */
  webMap?: string | null;
  /**
   * Open the web map in the workspace, to change it (Add data, rename, restyle, Save), instead of view-only. Default:
   * `?edit` in the page URL. A new map is always in the workspace.
   */
  edit?: boolean;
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
  edit,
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
      <MaybeSession on={viewer} id={webMap} edit={edit} syncUrl={syncUrl} onSaved={onMapSaved}>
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

/** The page URL asks for the workspace (`?edit`). */
function urlEdit(): boolean {
  if (typeof location === "undefined") return false;
  const edit = new URLSearchParams(location.search).get("edit");
  return edit !== null && edit !== "0" && edit !== "false";
}

/**
 * This page's URL with another `?webmap` (or none), keeping other parameters and the hash. A map opens view-only;
 * with `edit`, in the workspace.
 */
export function webMapPageUrl(id: string | null, edit = false): string {
  const url = new URL(location.href);
  if (id) url.searchParams.set("webmap", id);
  else url.searchParams.delete("webmap");
  if (id && edit) url.searchParams.set("edit", "1");
  else url.searchParams.delete("edit");
  return url.pathname + url.search + url.hash;
}

function MaybeSession({
  on,
  id,
  edit,
  syncUrl,
  onSaved,
  children,
}: {
  on: boolean;
  id: string | null | undefined;
  edit: boolean | undefined;
  syncUrl: boolean;
  onSaved?: (record: WebMapRecord, created: boolean) => void;
  children: ReactNode;
}) {
  const start = useMemo(() => (id === undefined ? urlMapId() : id), [id]);
  const editing = useMemo(() => edit ?? urlEdit(), [edit]);
  // A map saved from here stays in the workspace, also when the app then passes its id back as the map to open.
  const [savedHere, setSavedHere] = useState<string | null>(null);
  const saved = useCallback(
    (record: WebMapRecord, created: boolean) => {
      if (created) setSavedHere(record.id);
      if (onSaved) onSaved(record, created);
      else if (created && syncUrl) {
        try {
          history.replaceState(history.state, "", webMapPageUrl(record.id, true));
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
      <WebMapSessionProvider id={start} viewOnly={!!start && !editing && savedHere !== start} onSaved={saved}>
        {children}
      </WebMapSessionProvider>
    </ToastProvider>
  );
}

function Explorer({
  title,
  subtitle,
  logo,
  links,
  newMapHref,
  portalHref,
  home,
  mapTab,
  notificationsHref,
  settingsHref,
  syncUrl,
  ...map
}: Pick<
  CatalogExplorerAppProps,
  "title" | "subtitle" | "logo" | "links" | "newMapHref" | "portalHref" | "home" | "mapTab" | "notificationsHref" | "settingsHref"
> &
  Pick<MapWorkbenchProps, "bookmarks" | "tools" | "headerActions" | "layerChoices" | "syncUrl" | "embedUrl" | "hoverInfo" | "extraTools">) {
  const session = useWebMapSession();
  const mapHome = newMapHref ?? (typeof location === "undefined" ? undefined : webMapPageUrl(null).split("#")[0]);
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
  const browser = typeof location !== "undefined";
  // A link to a saved map opens it to look at, also when it is copied from the workspace.
  const mapId = session?.id ?? null;
  const viewOnly = !!session?.viewOnly;
  return (
    <MapWorkbench
      {...map}
      syncUrl={syncUrl}
      newMapHref={mapHome}
      viewHref={browser && mapId ? webMapPageUrl(mapId).split("#")[0] : undefined}
      shareUrl={browser && mapId && !viewOnly ? () => new URL(webMapPageUrl(mapId), location.href).href : undefined}
      workspaceHref={browser && mapId ? webMapPageUrl(mapId, true).split("#")[0] : undefined}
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
    />
  );
}
