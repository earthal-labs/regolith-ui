import type { LayerSpecification, Map as MapLibreMap, RequestTransformFunction } from "maplibre-gl";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flattenCollections, loadCatalog, loadItems, type FetchLike } from "../catalog/load";
import type { BBox, PortolanCatalog, PortolanCollection, PortolanItem } from "../catalog/types";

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

  /** Style asset key chosen per collection; undefined means the collection's default style. */
  styleKeys: Record<string, string | undefined>;
  setStyleKey: (id: string, key: string | undefined) => void;

  /** Current time (ISO string) shared by TimeSlider and anything that filters by time. */
  time: string | null;
  setTime: (time: string | null) => void;

  /** The live MapLibre map, once a <Map> inside the provider has loaded. */
  map: MapLibreMap | null;
  setMap: (map: MapLibreMap | null) => void;
  /** Current map view as [west, south, east, north]. */
  viewBBox: BBox | null;
  setViewBBox: (bbox: BBox | null) => void;

  /** Layers each collection actually drew, for the legend. */
  renderedLayers: Record<string, LayerSpecification[]>;
  setRenderedLayers: (id: string, layers: LayerSpecification[] | null) => void;
  /** Why a collection couldn't be drawn, if it couldn't. */
  problems: Record<string, string>;
  setProblem: (id: string, problem: string | null) => void;

  /** Load (once, then cached) the items of a collection. */
  getItems: (id: string) => Promise<PortolanItem[]>;
}

const PortolanContext = createContext<PortolanContextValue | null>(null);

export interface PortolanProviderProps {
  /** URL of the root catalog.json (or a single collection.json). */
  catalogUrl: string;
  /** Collection ids to show at start. */
  initialVisible?: string[];
  initialTime?: string | null;
  /** Custom fetch for catalog JSON, e.g. to sign URLs for a private catalog. */
  fetch?: FetchLike;
  /** Passed to MapLibre for tile and style requests. */
  transformRequest?: RequestTransformFunction;
  /** Called once the catalog has loaded. */
  onLoad?: (catalog: PortolanCatalog) => void;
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
  initialVisible = [],
  initialTime = null,
  fetch: customFetch,
  transformRequest,
  onLoad,
  children,
}: PortolanProviderProps) {
  const [catalog, setCatalog] = useState<PortolanCatalog | null>(null);
  const [status, setStatus] = useState<PortolanContextValue["status"]>("loading");
  const [error, setError] = useState<Error | null>(null);
  const [visible, setVisibleList] = useState<string[]>(initialVisible);
  const [styleKeys, setStyleKeys] = useState<Record<string, string | undefined>>({});
  const [time, setTime] = useState<string | null>(initialTime);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [viewBBox, setViewBBox] = useState<BBox | null>(null);
  const [renderedLayers, setRendered] = useState<Record<string, LayerSpecification[]>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const itemCache = useRef(new Map<string, Promise<PortolanItem[]>>());
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;

  const doFetch: FetchLike = useMemo(() => customFetch ?? ((input, init) => globalThis.fetch(input, init)), [customFetch]);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setError(null);
    itemCache.current.clear();
    loadCatalog(catalogUrl, { fetch: doFetch, signal: controller.signal })
      .then((c) => {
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
  }, [catalogUrl, doFetch]);

  const collections = useMemo(() => (catalog ? flattenCollections(catalog) : []), [catalog]);
  const byId = useMemo(() => new Map(collections.map((c) => [c.id, c])), [collections]);
  const getCollection = useCallback((id: string) => byId.get(id), [byId]);

  const setVisible = useCallback((id: string, on: boolean) => {
    setVisibleList((list) => (on ? (list.includes(id) ? list : [...list, id]) : list.filter((x) => x !== id)));
  }, []);
  const setStyleKey = useCallback((id: string, key: string | undefined) => setStyleKeys((s) => ({ ...s, [id]: key })), []);
  const setRenderedLayers = useCallback((id: string, layers: LayerSpecification[] | null) => {
    setRendered((r) => (layers ? { ...r, [id]: layers } : omit(r, id)));
  }, []);
  const setProblem = useCallback((id: string, problem: string | null) => {
    setProblems((p) => (problem ? (p[id] === problem ? p : { ...p, [id]: problem }) : omit(p, id)));
  }, []);

  const getItems = useCallback(
    (id: string) => {
      const cached = itemCache.current.get(id);
      if (cached) return cached;
      const collection = byId.get(id);
      const promise = collection ? loadItems(collection, { fetch: doFetch }) : Promise.resolve([]);
      itemCache.current.set(id, promise);
      return promise;
    },
    [byId, doFetch],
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
      styleKeys,
      setStyleKey,
      time,
      setTime,
      map,
      setMap,
      viewBBox,
      setViewBBox,
      renderedLayers,
      setRenderedLayers,
      problems,
      setProblem,
      getItems,
    }),
    [catalogUrl, catalog, collections, status, error, getCollection, doFetch, transformRequest, visible, setVisible, styleKeys, setStyleKey, time, map, viewBBox, renderedLayers, setRenderedLayers, problems, setProblem, getItems],
  );

  return <PortolanContext.Provider value={value}>{children}</PortolanContext.Provider>;
}

/** Everything the provider holds. Throws outside a <PortolanProvider>. */
export function usePortolan(): PortolanContextValue {
  const ctx = useContext(PortolanContext);
  if (!ctx) throw new Error("regolith-ui: this component must be inside a <PortolanProvider>.");
  return ctx;
}

/** One collection by id (undefined while loading or if the id is unknown). */
export function useCollection(id: string | undefined): PortolanCollection | undefined {
  const { getCollection } = usePortolan();
  return id ? getCollection(id) : undefined;
}

/** The live MapLibre map, or null before a <Map> has loaded. */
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
