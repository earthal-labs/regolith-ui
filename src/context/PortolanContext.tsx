import type { FilterSpecification, LayerSpecification, Map as MapLibreMap, RequestTransformFunction, StyleSpecification } from "maplibre-gl";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { catalogStartView, resolveStartView, viewerConfig, type ResolvedStartView, type StartView } from "../catalog/viewer";
import { canAccess, useAuth } from "../auth/AuthContext";
import { flattenCollections, loadCatalog, loadItems, pruneCatalog, type FetchLike } from "../catalog/load";
import type { TableJoin } from "../catalog/table";
import { symbologyOf, type Symbology } from "../catalog/symbology";
import type { SymbologyTarget } from "../catalog/symbologyTarget";
import { toInstant, type TimePeriod } from "../catalog/time";
import type { BBox, PortolanCatalog, PortolanCollection, PortolanItem } from "../catalog/types";
import { catalogWebMaps, webMapCollection, type WebMapRecord } from "../catalog/webmap";
import type { WebMapAdapter } from "../webmap/adapter";
import { useT } from "../i18n/I18n";

export interface PortolanContextValue {
  catalogUrl: string;
  catalog: PortolanCatalog | null;
  /** Every collection in the catalog tree, in link order. */
  collections: PortolanCollection[];
  status: "loading" | "ready" | "error";
  error: Error | null;
  getCollection: (id: string) => PortolanCollection | undefined;
  fetch: FetchLike;
  transformRequest?: RequestTransformFunction;

  /** Ids of collections shown on the map, in the order they were turned on. */
  visible: string[];
  setVisible: (id: string, visible: boolean) => void;

  /** Move a visible collection up (+1, drawn above more layers) or down (-1) in the draw order. */
  moveVisible: (id: string, delta: number) => void;
  /** Replace the whole draw order (bottom first). Ids not listed are switched off. */
  setVisibleOrder: (ids: string[]) => void;

  /**
   * The Layers panel's own order, top first, including layers that are switched off, so switching one on or off keeps
   * its place. Kept here so it survives the panel closing.
   */
  layerOrder: string[];
  setLayerOrder: (ids: string[]) => void;

  /** Names people gave layers in this session (Layers panel, Rename), by collection id. */
  layerTitles: Record<string, string>;
  setLayerTitle: (id: string, title: string | null) => void;
  /** A layer's name: the one given in this session, else its collection's title, else its id. */
  titleOf: (id: string) => string;

  /** Opacity per collection, 0 to 1 (default 1), multiplied with the style's own opacity. */
  opacity: Record<string, number>;
  setOpacity: (id: string, opacity: number) => void;

  /** Attribute filter per collection (a MapLibre filter expression), combined with the style's own filters. */
  filters: Record<string, FilterSpecification | undefined>;
  setFilter: (id: string, filter: FilterSpecification | undefined) => void;

  /** Basemap chosen at run time (BasemapGallery); undefined means the `<Map>`'s own `basemap` prop. */
  basemap: string | StyleSpecification | null | undefined;
  /** Id of the basemap chosen at run time, when it came from a list (BasemapGallery, saved maps). */
  basemapId: string | undefined;
  setBasemap: (basemap: string | StyleSpecification | null, id?: string) => void;

  /** A tool that has taken over map clicks (e.g. "measure"); FeatureInfo stays quiet while one is set. */
  activeTool: string | null;
  setActiveTool: (tool: string | null) => void;

  /** Style asset key chosen per collection; undefined means the collection's default style. */
  styleKeys: Record<string, string | undefined>;
  setStyleKey: (id: string, key: string | undefined) => void;

  /**
   * Symbology chosen in this session per collection (the Symbology panel). Undefined means the collection's published
   * `regolith:symbology`, else its style. Use `symbologyFor` for the one in effect.
   */
  symbology: Record<string, Symbology | undefined>;
  setSymbology: (id: string, symbology: Symbology | null) => void;
  /** The symbology a collection is drawn with: this session's choice, else the catalog's `regolith:symbology`. */
  symbologyFor: (id: string) => Symbology | undefined;
  /** What each drawn collection offers the Symbology panel (its fields, values or raster range), set by its layer. */
  symbologyTargets: Record<string, SymbologyTarget>;
  setSymbologyTarget: (id: string, target: SymbologyTarget | null) => void;

  /** Current time (ISO string) shared by TimeSlider and anything that filters by time. */
  time: string | null;
  /**
   * Change the shared time. Any change pauses playback (someone picked a time, so the animation shouldn't carry on past
   * it), except the player's own steps and automatic snaps, which pass `{ keepPlaying: true }`.
   */
  setTime: (time: string | null, options?: { keepPlaying?: boolean }) => void;
  /**
   * When set, show the whole period around `time` (e.g. the day's summary item) instead of the single step.
   * Set by PeriodTimeSlider's "All day" toggle; TimeSeriesLayer follows it.
   */
  timeSummary: TimeSummary | null;
  setTimeSummary: (summary: TimeSummary | null) => void;
  /**
   * Whether time is playing (a TimeSlider's Play). Layers use it to blend smoothly between steps instead of
   * cross-fading, and `playInterval` (ms per step) to time the blend.
   */
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  playInterval: number;
  setPlayInterval: (ms: number) => void;

  /** The live MapLibre map, once a `<Map>` inside the provider has loaded. */
  map: MapLibreMap | null;
  setMap: (map: MapLibreMap | null) => void;
  /** Current map view as [west, south, east, north]. */
  viewBBox: BBox | null;
  setViewBBox: (bbox: BBox | null) => void;
  /**
   * Where a `<Map>` without its own `center`, `zoom` or `bounds` opens: the site's area (Organization > Site), else the
   * provider's `view`, else the catalog's `"regolith:viewer".view`, else the area of the catalog's data
   * (`catalogStartView`). Undefined while the catalog is loading and for a catalog with no dataset that says where it is.
   */
  startView: ResolvedStartView | undefined;
  /** Used by the templates to pass in the site's own start area (Organization > Site > Maps). */
  setSiteStartView: (view: StartView | undefined) => void;

  /** Layers each collection actually drew, for the legend. */
  renderedLayers: Record<string, LayerSpecification[]>;
  setRenderedLayers: (id: string, layers: LayerSpecification[] | null) => void;
  /** Why a collection couldn't be drawn, if it couldn't. */
  problems: Record<string, string>;
  setProblem: (id: string, problem: string | null) => void;
  /** Collections still fetching what they need to draw (beyond map tiles), for a loading indicator. */
  loadingLayers: string[];
  setLayerLoading: (id: string, loading: boolean) => void;

  /** Load (once, then cached) the items of a collection. */
  getItems: (id: string) => Promise<PortolanItem[]>;

  /** Table joins in use per collection (set by PMTilesLayer), so FeatureInfo and others can read the joined table. */
  joins: Record<string, TableJoin>;
  setJoin: (id: string, join: TableJoin | null) => void;

  /** Re-read the catalog now, keeping the view, layers and time. Resolves true if anything changed. */
  refreshCatalog: () => Promise<boolean>;
  /** Where saved web maps live, when the app has a backend for them. */
  webMaps: WebMapAdapter | null;
  /**
   * Every web map the person may open: the catalog's own (`"regolith:webmaps"`) and saved ones. Each is also in
   * `collections` (kind "Map", no assets), so catalogs, search, featured rows and My content list it beside datasets.
   */
  webMapRecords: WebMapRecord[];
  /** Re-read the saved web maps, after a save or delete. */
  reloadWebMaps: () => Promise<void>;
  /**
   * Load collections from outside the catalog (a STAC collection.json, or a catalog.json and everything under it) so
   * they can go on the map. They are left out of dataset lists (`isExternal`). Resolves with what was added; rejects
   * with a message fit to show when nothing could be read.
   */
  addFromUrl: (url: string) => Promise<PortolanCollection[]>;
  /** How many times a refresh has brought newer catalog contents (0 until one does). */
  revision: number;
  /** When a refresh last brought newer contents (ms since the epoch), or null. */
  updatedAt: number | null;
}

/** Which period a summary covers, and the time zone its boundaries are in. */
export interface TimeSummary {
  period: TimePeriod;
  /** IANA time zone, e.g. "America/New_York". Default "UTC". */
  timeZone?: string;
}

/** When to re-read the catalog, for catalogs a pipeline updates during the day. */
export interface CatalogRefreshOptions {
  /** Re-read every this many milliseconds. */
  interval?: number;
  /** Re-read when the page becomes visible again or the window regains focus. Default true. */
  onFocus?: boolean;
}

/** Marks a collection added from a URL; holds the address it was added from. */
export const EXTERNAL_FIELD = "regolith:external";

/** True for a collection added from a URL rather than read from the catalog. */
export function isExternal(collection: { raw: Record<string, unknown> } | null | undefined): boolean {
  return typeof collection?.raw?.[EXTERNAL_FIELD] === "string";
}

const PortolanContext = /* @__PURE__ */ createContext<PortolanContextValue | null>(null);

export interface PortolanProviderProps {
  /** URL of the root catalog.json (or a single collection.json). */
  catalogUrl: string;
  /** Collection ids to show at start. Without it, the catalog's `"regolith:viewer".visible` is used. */
  initialVisible?: string[];
  /** The instant the time slider starts at (ISO 8601). Leave it out to start where each time layer would anyway. */
  initialTime?: string | null;
  /** Custom fetch for catalog JSON, e.g. to sign URLs for a private catalog. */
  fetch?: FetchLike;
  /**
   * Read the catalog in this language (an RFC 5646 tag such as `de`) wherever it has a translation (Portolan's
   * alternate-language trees); anything untranslated keeps its own language. The loaded catalog's `languages` lists
   * what is offered. Changing it re-reads the catalog and keeps the view.
   */
  language?: string;
  /** Passed to MapLibre for tile and style requests. */
  transformRequest?: RequestTransformFunction;
  /** Called once the catalog has loaded. */
  onLoad?: (catalog: PortolanCatalog) => void;
  /**
   * Re-read the catalog while the page is open: a number is an interval in milliseconds, or pass options.
   * The view, visible layers, filters and styles stay; the time moves to the nearest step in the new data.
   */
  refresh?: number | CatalogRefreshOptions;
  /** Called after a refresh that brought newer catalog contents. */
  onRefresh?: (catalog: PortolanCatalog) => void;
  /** Saved web maps (createHttpWebMaps, or your own). They are listed beside the catalog's datasets. */
  webMaps?: WebMapAdapter;
  /**
   * Where maps open: `{ center: [lon, lat], zoom }`, `{ bbox }` or `{ bookmark: "name" }` (one of the catalog's
   * bookmarks). Default: the catalog's `"regolith:viewer".view`, else the area of its data. A `<Map>`'s own `center`,
   * `zoom` or `bounds` win.
   */
  view?: StartView;
  /** The app; any part of it can then call `usePortolan`. */
  children?: ReactNode;
}

function omit<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

/** Loads a Portolan catalog and shares it, plus map state, with every regolith-ui component inside it. */
export function PortolanProvider({
  catalogUrl,
  initialVisible,
  initialTime = null,
  fetch: customFetch,
  transformRequest,
  language,
  onLoad,
  refresh,
  onRefresh,
  webMaps,
  view,
  children,
}: PortolanProviderProps): ReactElement {
  const t = useT();
  const [loaded, setCatalog] = useState<PortolanCatalog | null>(null);
  // Collections the user can't open are dropped here, before any component sees them: no card, count, search hit,
  // filter or item page may give them away. The server must still keep the files private (and should leave them
  // out of the listings it serves).
  const user = useAuth()?.user;
  const catalog = useMemo(() => (loaded ? pruneCatalog(loaded, (c) => canAccess(c, user)) : null), [loaded, user]);
  const [status, setStatus] = useState<PortolanContextValue["status"]>("loading");
  const [error, setError] = useState<Error | null>(null);
  const [visible, setVisibleList] = useState<string[]>(initialVisible ?? []);
  const catalogDefaults = useRef(initialVisible === undefined);
  const [styleKeys, setStyleKeys] = useState<Record<string, string | undefined>>({});
  const [opacity, setOpacities] = useState<Record<string, number>>({});
  const [symbology, setSymbologies] = useState<Record<string, Symbology | undefined>>({});
  const [symbologyTargets, setTargets] = useState<Record<string, SymbologyTarget>>({});
  const [filters, setFilters] = useState<Record<string, FilterSpecification | undefined>>({});
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [basemapChoice, setBasemapChoice] = useState<{ style: string | StyleSpecification | null; id?: string } | undefined>(undefined);
  const basemap = basemapChoice?.style;
  const basemapId = basemapChoice?.id;
  const setBasemap = useCallback((style: string | StyleSpecification | null, id?: string) => setBasemapChoice({ style, id }), []);
  const [time, setTimeRaw] = useState<string | null>(() => toInstant(initialTime));
  // Every time set from outside (sliders, URL state, apps) is stored canonical, so it matches item and table times.
  const [playing, setPlaying] = useState(false);
  const setTime = useCallback((t: string | null, options?: { keepPlaying?: boolean }) => {
    setTimeRaw(t === null ? null : (toInstant(t) ?? t));
    if (!options?.keepPlaying) setPlaying(false);
  }, []);
  const [timeSummary, setTimeSummary] = useState<TimeSummary | null>(null);
  const [playInterval, setPlayInterval] = useState(1000);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [viewBBox, setViewBBox] = useState<BBox | null>(null);
  // Where maps open: the site's own area wins, then the app's `view`, then the catalog's, then the area of the
  // catalog's data (only the datasets this person may see).
  const [siteView, setSiteStartView] = useState<StartView | undefined>(undefined);
  const viewKey = JSON.stringify([siteView ?? null, view ?? null]);
  const startView = useMemo((): ResolvedStartView | undefined => {
    const config = viewerConfig(catalog);
    const chosen = resolveStartView(siteView, config.bookmarks) ?? resolveStartView(view, config.bookmarks) ?? resolveStartView(config.view, config.bookmarks);
    return chosen ?? (catalog ? catalogStartView(catalog) : undefined);
    // The views are compared by content, so an object written inline doesn't move the map on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, viewKey]);
  const [renderedLayers, setRendered] = useState<Record<string, LayerSpecification[]>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [loadingLayers, setLoadingLayers] = useState<string[]>([]);
  const itemCache = useRef(new Map<string, Promise<PortolanItem[]>>());
  const [joins, setJoins] = useState<Record<string, TableJoin>>({});
  const [revision, setRevision] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const catalogRef = useRef<{ url: string; json: string } | null>(null);
  const refreshing = useRef<Promise<boolean> | null>(null);

  const doFetch: FetchLike = useMemo(() => customFetch ?? ((input, init) => globalThis.fetch(input, init)), [customFetch]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setError(null);
    itemCache.current.clear();
    catalogRef.current = null;
    // "no-cache": ask the server every time (a cheap 304 when nothing changed). A catalog served without
    // Cache-Control would otherwise be reused from the browser cache for hours, so a reload undid fresh edits.
    loadCatalog(catalogUrl, { fetch: doFetch, signal: controller.signal, cache: "no-cache", language })
      .then((c) => {
        catalogRef.current = { url: catalogUrl, json: JSON.stringify(c) };
        // The catalog's own opening layers, set in the same render as the catalog so URL state restored after it wins.
        if (catalogDefaults.current) {
          catalogDefaults.current = false;
          const ids = new Set(flattenCollections(c).map((x) => x.id));
          const start = (viewerConfig(c).visible ?? []).filter((id) => ids.has(id));
          if (start.length) setVisibleList((list) => (list.length ? list : start));
        }
        setCatalog(c);
        setStatus("ready");
        onLoadRef.current?.(c);
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e : new Error(String(e)));
        setStatus("error");
      });
    return () => controller.abort();
  }, [catalogUrl, doFetch, language]);

  const refreshCatalog = useCallback((): Promise<boolean> => {
    if (refreshing.current) return refreshing.current;
    const url = catalogUrl;
    // "no-cache" also updates the browser's copy, so the next page load starts from what this refresh saw.
    const run = loadCatalog(url, { fetch: doFetch, cache: "no-cache", language })
      .then((c) => {
        const json = JSON.stringify(c);
        // Ignore a refresh that raced a catalogUrl change, or the first load still running, or nothing new.
        if (catalogRef.current?.url !== url || catalogRef.current.json === json) return false;
        catalogRef.current = { url, json };
        itemCache.current.clear();
        setCatalog(c);
        setRevision((r) => r + 1);
        setUpdatedAt(Date.now());
        onRefreshRef.current?.(c);
        return true;
      })
      // A failed refresh keeps the data already shown; the next one tries again.
      .catch(() => false)
      .finally(() => {
        refreshing.current = null;
      });
    refreshing.current = run;
    return run;
  }, [catalogUrl, doFetch, language]);

  const refreshInterval = typeof refresh === "number" ? refresh : refresh?.interval;
  const refreshOnFocus = refresh !== undefined && (typeof refresh === "number" || refresh.onFocus !== false);
  useEffect(() => {
    if (!refreshInterval || refreshInterval <= 0) return;
    const handle = setInterval(() => void refreshCatalog(), refreshInterval);
    return () => clearInterval(handle);
  }, [refreshInterval, refreshCatalog]);
  useEffect(() => {
    if (!refreshOnFocus || typeof window === "undefined") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshCatalog();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refreshOnFocus, refreshCatalog]);

  // Saved web maps: read once per person (signing in or out changes which maps they may open), and after a save.
  const [savedMaps, setSavedMaps] = useState<WebMapRecord[]>([]);
  const mapsRun = useRef(0);
  const reloadWebMaps = useCallback(async () => {
    const run = ++mapsRun.current;
    if (!webMaps) return setSavedMaps((old) => (old.length ? [] : old));
    try {
      const list = await webMaps.list();
      if (run === mapsRun.current) setSavedMaps(list.filter((r) => r && typeof r.id === "string" && r.map).map((r) => ({ ...r, source: "saved" as const })));
    } catch {
      // No saved maps is better than no catalog: the datasets still list, and the viewer reports a failed open itself.
      if (run === mapsRun.current) setSavedMaps([]);
    }
  }, [webMaps]);
  useEffect(() => {
    void reloadWebMaps();
  }, [reloadWebMaps, user?.id]);

  // Collections added from a URL (Add data, or a web map's layer from outside the catalog). Catalog ids win on a clash.
  const [external, setExternal] = useState<PortolanCollection[]>([]);
  const dataCollections = useMemo(() => {
    const own = catalog ? flattenCollections(catalog) : [];
    const ids = new Set(own.map((c) => c.id));
    return [...own, ...external.filter((c) => !ids.has(c.id))];
  }, [catalog, external]);
  const webMapRecords = useMemo(() => {
    const own = catalogWebMaps(catalog);
    const taken = new Set([...dataCollections.map((c) => c.id), ...own.map((r) => r.id)]);
    // A saved map can't shadow a dataset or a catalog map with the same id.
    return [...own, ...savedMaps.filter((r) => !taken.has(r.id))];
  }, [catalog, dataCollections, savedMaps]);
  const collections = useMemo(() => {
    const data = new Map(dataCollections.map((c) => [c.id, c]));
    return [...dataCollections, ...webMapRecords.map((r) => webMapCollection(r, (id) => data.get(id), catalogUrl))];
  }, [dataCollections, webMapRecords, catalogUrl]);
  const byId = useMemo(() => new Map(collections.map((c) => [c.id, c])), [collections]);
  // Items only ever come from datasets, so saved maps arriving never restarts item loading.
  const dataById = useMemo(() => new Map(dataCollections.map((c) => [c.id, c])), [dataCollections]);
  const getCollection = useCallback((id: string) => byId.get(id), [byId]);

  const setVisible = useCallback((id: string, on: boolean) => {
    setVisibleList((list) => (on ? (list.includes(id) ? list : [...list, id]) : list.filter((x) => x !== id)));
  }, []);
  const moveVisible = useCallback((id: string, delta: number) => {
    setVisibleList((list) => {
      const i = list.indexOf(id);
      const j = Math.max(0, Math.min(list.length - 1, i + delta));
      if (i < 0 || i === j) return list;
      const next = [...list];
      next.splice(i, 1);
      next.splice(j, 0, id);
      return next;
    });
  }, []);
  const setVisibleOrder = useCallback((ids: string[]) => {
    setVisibleList((list) => {
      const next = [...new Set(ids)];
      return next.length === list.length && next.every((id, i) => list[i] === id) ? list : next;
    });
  }, []);
  const [layerOrder, setLayerOrderState] = useState<string[]>([]);
  const setLayerOrder = useCallback((ids: string[]) => {
    setLayerOrderState((prev) => (prev.length === ids.length && prev.every((id, i) => ids[i] === id) ? prev : ids));
  }, []);
  const [layerTitles, setLayerTitles] = useState<Record<string, string>>({});
  const setLayerTitle = useCallback((id: string, title: string | null) => {
    setLayerTitles((t) => (title?.trim() ? { ...t, [id]: title.trim() } : omit(t, id)));
  }, []);
  const titleOf = useCallback((id: string) => layerTitles[id] ?? byId.get(id)?.title ?? id, [layerTitles, byId]);
  const setOpacity = useCallback((id: string, value: number) => setOpacities((o) => ({ ...o, [id]: Math.max(0, Math.min(1, value)) })), []);
  const setFilter = useCallback(
    (id: string, filter: FilterSpecification | undefined) => setFilters((f) => (filter ? { ...f, [id]: filter } : omit(f, id))),
    [],
  );
  const setStyleKey = useCallback((id: string, key: string | undefined) => setStyleKeys((s) => ({ ...s, [id]: key })), []);
  const setSymbology = useCallback((id: string, sym: Symbology | null) => setSymbologies((s) => (sym ? { ...s, [id]: sym } : omit(s, id))), []);
  const symbologyFor = useCallback((id: string) => symbology[id] ?? symbologyOf(byId.get(id)), [symbology, byId]);
  const setSymbologyTarget = useCallback(
    (id: string, target: SymbologyTarget | null) => setTargets((t) => (target ? { ...t, [id]: target } : omit(t, id))),
    [],
  );
  const setRenderedLayers = useCallback((id: string, layers: LayerSpecification[] | null) => {
    setRendered((r) => (layers ? { ...r, [id]: layers } : omit(r, id)));
  }, []);
  const setJoin = useCallback((id: string, join: TableJoin | null) => setJoins((j) => (join ? { ...j, [id]: join } : omit(j, id))), []);
  const setProblem = useCallback((id: string, problem: string | null) => {
    setProblems((p) => (problem ? (p[id] === problem ? p : { ...p, [id]: problem }) : omit(p, id)));
  }, []);

  const setLayerLoading = useCallback((id: string, on: boolean) => {
    setLoadingLayers((l) => (on ? (l.includes(id) ? l : [...l, id]) : l.includes(id) ? l.filter((x) => x !== id) : l));
  }, []);

  const getItems = useCallback(
    (id: string) => {
      const cached = itemCache.current.get(id);
      if (cached) return cached;
      const collection = dataById.get(id);
      // After a refresh, revalidate items with the server instead of trusting the HTTP cache.
      const promise = collection ? loadItems(collection, { fetch: doFetch, cache: revision > 0 ? "no-cache" : undefined }) : Promise.resolve([]);
      itemCache.current.set(id, promise);
      return promise;
    },
    [dataById, doFetch, revision],
  );

  const addFromUrl = useCallback(
    async (url: string): Promise<PortolanCollection[]> => {
      let href: string;
      try {
        href = new URL(url.trim()).href;
      } catch {
        throw new Error(t("addData.notAnAddress"));
      }
      if (!/^https?:/i.test(href)) throw new Error(t("addData.useHttp"));
      let loaded: PortolanCatalog;
      try {
        loaded = await loadCatalog(href, { fetch: doFetch });
      } catch {
        throw new Error(t("addData.notACatalog"));
      }
      const found = flattenCollections(loaded).map((c) => ({ ...c, path: [], raw: { ...c.raw, [EXTERNAL_FIELD]: href, "regolith:listed": false } }));
      if (!found.length) throw new Error(t("addData.noCollections"));
      setExternal((list) => {
        const known = new Set(list.map((c) => c.id));
        return [...list, ...found.filter((c) => !known.has(c.id))];
      });
      return found;
    },
    [doFetch, t],
  );

  const value = useMemo<PortolanContextValue>(
    () => ({
      catalogUrl,
      catalog,
      collections,
      status,
      error,
      getCollection,
      fetch: doFetch,
      transformRequest,
      visible,
      setVisible,
      moveVisible,
      setVisibleOrder,
      layerOrder,
      setLayerOrder,
      layerTitles,
      setLayerTitle,
      titleOf,
      opacity,
      setOpacity,
      filters,
      setFilter,
      basemap,
      basemapId,
      setBasemap,
      activeTool,
      setActiveTool,
      styleKeys,
      setStyleKey,
      symbology,
      setSymbology,
      symbologyFor,
      symbologyTargets,
      setSymbologyTarget,
      time,
      setTime,
      timeSummary,
      setTimeSummary,
      playing,
      setPlaying,
      playInterval,
      setPlayInterval,
      map,
      setMap,
      viewBBox,
      setViewBBox,
      startView,
      setSiteStartView,
      renderedLayers,
      setRenderedLayers,
      problems,
      setProblem,
      loadingLayers,
      setLayerLoading,
      getItems,
      joins,
      setJoin,
      webMaps: webMaps ?? null,
      webMapRecords,
      reloadWebMaps,
      addFromUrl,
      refreshCatalog,
      revision,
      updatedAt,
    }),
    [
      catalogUrl,
      catalog,
      collections,
      status,
      error,
      getCollection,
      doFetch,
      transformRequest,
      visible,
      setVisible,
      moveVisible,
      setVisibleOrder,
      layerOrder,
      setLayerOrder,
      layerTitles,
      setLayerTitle,
      titleOf,
      opacity,
      setOpacity,
      filters,
      setFilter,
      basemap,
      basemapId,
      setBasemap,
      activeTool,
      styleKeys,
      setStyleKey,
      symbology,
      setSymbology,
      symbologyFor,
      symbologyTargets,
      setSymbologyTarget,
      time,
      setTime,
      timeSummary,
      playing,
      playInterval,
      map,
      viewBBox,
      startView,
      renderedLayers,
      setRenderedLayers,
      problems,
      setProblem,
      loadingLayers,
      setLayerLoading,
      getItems,
      joins,
      setJoin,
      webMaps,
      webMapRecords,
      reloadWebMaps,
      addFromUrl,
      refreshCatalog,
      revision,
      updatedAt,
    ],
  );

  return <PortolanContext.Provider value={value}>{children}</PortolanContext.Provider>;
}

/**
 * A second map inside the same provider: everything below it shares the catalog, time, opacity, filters and styles,
 * but has its own map and keeps what it draws (layers drawn, problems, loading, joins) to itself. `CompareMaps` puts
 * each of its maps in one, so one time slider drives both and neither map's layers reach the other's legend.
 */
export function MapScope({ children }: { children?: ReactNode }): ReactElement {
  const outer = usePortolan();
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [renderedLayers, setRendered] = useState<Record<string, LayerSpecification[]>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [loadingLayers, setLoadingLayers] = useState<string[]>([]);
  const [joins, setJoins] = useState<Record<string, TableJoin>>({});
  const [symbologyTargets, setTargets] = useState<Record<string, SymbologyTarget>>({});
  const setRenderedLayers = useCallback(
    (id: string, layers: LayerSpecification[] | null) => setRendered((r) => (layers ? { ...r, [id]: layers } : omit(r, id))),
    [],
  );
  const setProblem = useCallback(
    (id: string, problem: string | null) => setProblems((p) => (problem ? (p[id] === problem ? p : { ...p, [id]: problem }) : omit(p, id))),
    [],
  );
  const setLayerLoading = useCallback(
    (id: string, on: boolean) => setLoadingLayers((l) => (on ? (l.includes(id) ? l : [...l, id]) : l.includes(id) ? l.filter((x) => x !== id) : l)),
    [],
  );
  const setJoin = useCallback((id: string, join: TableJoin | null) => setJoins((j) => (join ? { ...j, [id]: join } : omit(j, id))), []);
  const setSymbologyTarget = useCallback(
    (id: string, target: SymbologyTarget | null) => setTargets((t) => (target ? { ...t, [id]: target } : omit(t, id))),
    [],
  );
  const value = useMemo<PortolanContextValue>(
    () => ({
      ...outer,
      map,
      setMap,
      renderedLayers,
      setRenderedLayers,
      problems,
      setProblem,
      loadingLayers,
      setLayerLoading,
      joins,
      setJoin,
      symbologyTargets,
      setSymbologyTarget,
    }),
    [outer, map, renderedLayers, setRenderedLayers, problems, setProblem, loadingLayers, setLayerLoading, joins, setJoin, symbologyTargets, setSymbologyTarget],
  );
  return <PortolanContext.Provider value={value}>{children}</PortolanContext.Provider>;
}

/** Everything the provider holds. Throws outside a `<PortolanProvider>`. */
export function usePortolan(): PortolanContextValue {
  const ctx = useContext(PortolanContext);
  if (!ctx) throw new Error("regolith-ui: this component must be inside a <PortolanProvider>.");
  return ctx;
}

/** Everything the provider holds, or null outside a `<PortolanProvider>` (for components that also work without one). */
export function useOptionalPortolan(): PortolanContextValue | null {
  return useContext(PortolanContext);
}

/** One collection by id (undefined while loading or if the id is unknown). */
export function useCollection(id: string | undefined): PortolanCollection | undefined {
  const { getCollection } = usePortolan();
  return id ? getCollection(id) : undefined;
}

/** The live MapLibre map, or null before a `<Map>` has loaded. */
export function useMap(): MapLibreMap | null {
  return usePortolan().map;
}

/** A collection's items, loaded on first use and cached. */
export function useItems(id: string | undefined): { items: PortolanItem[]; loading: boolean } {
  const { getItems } = usePortolan();
  const [state, setState] = useState<{ id?: string; items: PortolanItem[]; loading: boolean }>({ items: [], loading: !!id });
  useEffect(() => {
    if (!id) {
      setState({ items: [], loading: false });
      return;
    }
    let live = true;
    setState({ id, items: [], loading: true });
    getItems(id).then((items) => live && setState({ id, items, loading: false }));
    return () => {
      live = false;
    };
  }, [id, getItems]);
  return { items: state.items, loading: state.loading };
}
