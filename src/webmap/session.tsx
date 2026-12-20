// The web map open in a map viewer: which map it is, which layers belong to it (switched-off ones included), whether it
// has unsaved changes, and saving it. The map's state itself lives in PortolanProvider (visible layers, order, titles,
// opacity, symbology, basemap); this reads it into a WebMap document on save and writes a document into it on open.
import type { Map as MapLibreMap } from "maplibre-gl";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { zoomToBBox } from "../catalog/geo";
import type { BBox } from "../catalog/types";
import { catalogWebMaps, checkWebMap, isWebMap, newWebMap, type WebMap, type WebMapLayer, type WebMapRecord, type WebMapView } from "../catalog/webmap";
import { EXTERNAL_FIELD, isExternal, usePortolan, type PortolanContextValue } from "../context/PortolanContext";
import { useOptionalPortal } from "../portal/PortalContext";
import { reconcileOrder } from "../tools/layerOrder";
import { parseHash } from "../tools/ShareLink";
import { useT } from "../i18n/I18n";
import { resolveBasemapStyle, useBasemaps } from "../basemaps/BasemapContext";

/** The details a person gives a map when saving it. */
export type WebMapMeta = Pick<WebMap, "title" | "summary" | "description" | "tags">;

export interface WebMapSession {
  /** The saved map's id, or null for a map that hasn't been saved. */
  id: string | null;
  record: WebMapRecord | null;
  /** The map as last opened or saved. */
  saved: WebMap;
  /** The collections in this map, switched off or on. */
  layers: string[];
  status: "loading" | "ready" | "missing" | "error";
  /** Why it couldn't open, fit to show. */
  error?: string;
  /** Layers the map names that the catalog no longer has (or the person can't open). They are kept out of the map. */
  missing: string[];
  /** The layers, their order, names, styles or the basemap changed since the map was opened or saved. */
  dirty: boolean;
  /** Saving over this map is allowed (it's new, or the person may edit it). */
  canSave: boolean;
  /** Saving a new map is allowed. */
  canCreate: boolean;
  /** The map is open to look at, not to change: its author's layers, styles and view, and nothing to save. */
  viewOnly: boolean;
  /** Take a layer out of the map. */
  remove: (collectionId: string) => void;
  /** The map as it is now, as a document. */
  snapshot: (details?: Partial<WebMapMeta>) => WebMap;
  /** Save over the map, or as a new map when it has no id. */
  save: (details?: Partial<WebMapMeta>) => Promise<WebMapRecord>;
  /** Save as a new map, owned by the person saving. */
  saveAs: (details: Partial<WebMapMeta>) => Promise<WebMapRecord>;
}

const SessionContext = /* @__PURE__ */ createContext<WebMapSession | null>(null);

/** The open web map, inside a map viewer that has one (CatalogExplorerApp with `webMaps` or `webMap`). */
export function useWebMapSession(): WebMapSession | null {
  return useContext(SessionContext);
}

type Ctx = PortolanContextValue;

/** The map's layers, bottom first, as they are drawn and named now. */
function currentLayers(ctx: Ctx, layers: string[]): WebMapLayer[] {
  const on = new Set(ctx.visible);
  const topFirst = [...ctx.visible].reverse().filter((id) => layers.includes(id));
  const off = layers.filter((id) => !on.has(id));
  const order = reconcileOrder(ctx.layerOrder, topFirst, off).filter((id) => layers.includes(id));
  return [...order].reverse().map((collection) => {
    const layer: WebMapLayer = { collection };
    const col = ctx.getCollection(collection);
    if (isExternal(col)) layer.url = String(col!.raw[EXTERNAL_FIELD]);
    if (!on.has(collection)) layer.visible = false;
    const title = ctx.layerTitles[collection];
    if (title) layer.title = title;
    const opacity = ctx.opacity[collection];
    if (typeof opacity === "number" && opacity < 1) layer.opacity = Math.max(0, opacity);
    const symbology = ctx.symbology[collection];
    if (symbology) layer.symbology = symbology;
    return layer;
  });
}

function currentView(map: MapLibreMap | null): WebMapView | undefined {
  if (!map) return undefined;
  const c = map.getCenter();
  const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
  const view: WebMapView = { center: [round(c.lng, 6), round(c.lat, 6)], zoom: round(map.getZoom(), 2) };
  const bearing = round(map.getBearing(), 1);
  const pitch = round(map.getPitch(), 1);
  if (bearing) view.bearing = bearing;
  if (pitch) view.pitch = pitch;
  return view;
}

/** What makes a map "changed": everything but the view, which moves whenever someone looks around. */
const contentKey = (layers: WebMapLayer[], basemap: unknown, basemapId?: string) =>
  JSON.stringify({ layers, basemap: basemapId ?? (typeof basemap === "string" || basemap === null ? basemap : undefined) });

function unionBBox(boxes: BBox[]): BBox | undefined {
  if (!boxes.length) return undefined;
  return [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
}

export interface WebMapSessionProviderProps {
  /** The map to open. Without it, a new, empty map. */
  id?: string | null;
  /** A map that isn't saved anywhere, opened as it is given instead of looking one up by `id`: a dataset on its own, say. */
  map?: WebMap;
  /**
   * Open the map to look at, not to change: switching a layer off is not an unsaved change, and leaving never asks.
   * The app leaves out what changes a map (Add data, remove, Save). Default false.
   */
  viewOnly?: boolean;
  /** Called after a save, with the saved record: e.g. put its id in the URL. */
  onSaved?: (record: WebMapRecord, created: boolean) => void;
  /** The map app; any part of it can then use the open web map. */
  children?: ReactNode;
}

/** Opens a web map into the provider's state and keeps track of it. Put it inside a PortolanProvider. */
export function WebMapSessionProvider({ id = null, map: given, viewOnly = false, onSaved, children }: WebMapSessionProviderProps) {
  const ctx = usePortolan();
  const portal = useOptionalPortal();
  const t = useT();
  const { catalog, status: catalogStatus, webMaps, getCollection, map, reloadWebMaps } = ctx;
  const ctxRef = useRef(ctx);
  const basemaps = useBasemaps();
  const basemapsRef = useRef(basemaps);
  basemapsRef.current = basemaps;
  ctxRef.current = ctx;
  const [openId, setOpenId] = useState<string | null>(id);
  // A document given by the app is opened again only when what it says changes, not each time the app renders.
  const givenKey = given ? JSON.stringify(given) : null;
  const givenRef = useRef(given);
  givenRef.current = given;
  const [record, setRecord] = useState<WebMapRecord | null>(null);
  const [saved, setSaved] = useState<WebMap>(() => newWebMap());
  const [layers, setLayers] = useState<string[]>([]);
  const [status, setStatus] = useState<WebMapSession["status"]>("loading");
  const [error, setError] = useState<string | undefined>();
  const [missing, setMissing] = useState<string[]>([]);
  const [baseline, setBaseline] = useState<string | null>(null);
  const pendingView = useRef<{ view?: WebMapView; bbox?: BBox } | null>(null);
  const settle = useRef(false);
  const [applied, setApplied] = useState(0);
  // A map with layers from outside the catalog waits for them to load, then opens on the next render.
  const [pending, setPending] = useState<WebMap | null>(null);

  // A new id from outside opens that map, unless it is the map just saved (the app put its id in the URL).
  const recordId = useRef<string | null>(id);
  useEffect(() => {
    if (id !== recordId.current) {
      recordId.current = id;
      setOpenId(id);
    }
  }, [id]);

  /** Write a document into the provider: layers, order, names, opacity, styles, basemap; the view once the map exists. */
  const apply = useCallback((doc: WebMap) => {
    const c = ctxRef.current;
    const usable = doc.layers.filter((l) => {
      const col = c.getCollection(l.collection);
      return !!col && !isWebMap(col);
    });
    setMissing(doc.layers.filter((l) => !usable.includes(l)).map((l) => l.collection));
    const ids = usable.map((l) => l.collection);
    for (const id of c.visible) if (!ids.includes(id)) c.setVisible(id, false);
    c.setVisibleOrder(usable.filter((l) => l.visible !== false).map((l) => l.collection));
    c.setLayerOrder([...ids].reverse());
    for (const l of usable) {
      c.setLayerTitle(l.collection, l.title ?? null);
      c.setOpacity(l.collection, l.opacity ?? 1);
      c.setSymbology(l.collection, l.symbology ?? null);
    }
    const listed = doc.basemapId ? basemapsRef.current?.options.find((o) => o.id === doc.basemapId) : undefined;
    if (listed)
      void resolveBasemapStyle(listed).then(
        (style) => ctxRef.current.setBasemap(style, listed.id),
        () => undefined,
      );
    else if (doc.basemap !== undefined) c.setBasemap(doc.basemap);
    setLayers(ids);
    const boxes = usable.map((l) => c.getCollection(l.collection)?.bbox).filter((b): b is BBox => !!b);
    // A link with a view in its URL (#map=zoom/lat/lng) opens there instead. A portal's "#map=<id>" is a page, not a view.
    const linked = typeof location !== "undefined" && parseHash(location.hash).zoom !== undefined;
    pendingView.current = linked ? null : doc.view ? { view: doc.view } : { bbox: unionBBox(boxes) };
    // The baseline is read once the provider has these values (next render), so "unsaved changes" starts clear.
    settle.current = true;
    setApplied((n) => n + 1);
  }, []);

  // Open the map once the catalog has loaded: the catalog's own maps first, then the backend.
  useEffect(() => {
    if (catalogStatus !== "ready") return;
    let live = true;
    const own = givenKey ? (checkWebMap(givenRef.current) as { map?: WebMap }).map : undefined;
    if (own) {
      setRecord(null);
      setSaved(own);
      apply(own);
      setStatus("ready");
      return;
    }
    if (!openId) {
      const blank = newWebMap();
      setRecord(null);
      setSaved(blank);
      apply(blank);
      setStatus("ready");
      return;
    }
    setStatus("loading");
    void (async () => {
      let found: WebMapRecord | null = catalogWebMaps(catalog).find((r) => r.id === openId) ?? null;
      if (!found && webMaps) {
        try {
          found = await webMaps.get(openId);
        } catch (e) {
          if (!live) return;
          setError(e instanceof Error ? e.message : t("webmap.openFailed"));
          setStatus("error");
          return;
        }
      }
      if (!live) return;
      const doc = found ? (checkWebMap(found.map) as { map?: WebMap }).map : undefined;
      if (!found || !doc) {
        setStatus("missing");
        return;
      }
      const outside = [...new Set(doc.layers.filter((l) => l.url && !ctxRef.current.getCollection(l.collection)).map((l) => l.url!))];
      // A layer whose address no longer answers is reported missing, like a layer the catalog lost.
      await Promise.all(outside.map((u) => ctxRef.current.addFromUrl(u).catch(() => [])));
      if (!live) return;
      setRecord({ ...found, map: doc });
      setSaved(doc);
      setPending(doc);
    })();
    return () => {
      live = false;
    };
    // The catalog object changes on refresh; a refresh must not reopen the map over someone's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, givenKey, catalogStatus, webMaps, apply]);

  useEffect(() => {
    if (!pending) return;
    setPending(null);
    apply(pending);
    setStatus("ready");
  }, [pending, apply]);

  // The view goes on once the map exists (it may be created after the catalog loads).
  useEffect(() => {
    const p = pendingView.current;
    if (!map || !p || status !== "ready") return;
    pendingView.current = null;
    if (p.view) map.jumpTo({ center: p.view.center, zoom: p.view.zoom, bearing: p.view.bearing ?? 0, pitch: p.view.pitch ?? 0 });
    else if (p.bbox) zoomToBBox(map, p.bbox, { padding: 40, animate: false });
  }, [map, status, saved]);

  // Layers switched on from the catalog join the map.
  useEffect(() => {
    if (status !== "ready") return;
    const added = ctx.visible.filter((v) => !layers.includes(v) && !isWebMap(getCollection(v)));
    if (added.length) setLayers((list) => [...list, ...added.filter((a) => !list.includes(a))]);
  }, [ctx.visible, layers, status, getCollection]);

  const nowLayers = useMemo(
    () => (status === "ready" ? currentLayers(ctx, layers) : []),
    [status, ctx.visible, ctx.layerOrder, ctx.layerTitles, ctx.opacity, ctx.symbology, layers], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const key = contentKey(nowLayers, ctx.basemap, ctx.basemapId);
  useEffect(() => {
    if (!settle.current || status !== "ready") return;
    settle.current = false;
    setBaseline(key);
  }, [key, status, applied]);
  // A map open to look at has nothing to save, whatever the visitor switches on or off.
  const dirty = !viewOnly && status === "ready" && baseline !== null && key !== baseline;

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty || typeof window === "undefined") return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const remove = useCallback((collectionId: string) => {
    ctxRef.current.setVisible(collectionId, false);
    setLayers((list) => list.filter((x) => x !== collectionId));
  }, []);

  const snapshot = useCallback(
    (details: Partial<WebMapMeta> = {}): WebMap => {
      const c = ctxRef.current;
      const doc: WebMap = { ...saved, ...details, version: 1, layers: currentLayers(c, layers) };
      const view = currentView(c.map);
      if (view) doc.view = view;
      if (typeof c.basemap === "string" || c.basemap === null) doc.basemap = c.basemap;
      else delete doc.basemap;
      if (c.basemapId) doc.basemapId = c.basemapId;
      else delete doc.basemapId;
      for (const k of ["summary", "description"] as const) if (!doc[k]?.trim()) delete doc[k];
      if (!doc.tags?.length) delete doc.tags;
      return doc;
    },
    [saved, layers],
  );

  const canCreate = !!webMaps && (!portal || portal.can("content:create"));
  const canSave = !!webMaps && (record ? record.source === "saved" && !!record.canEdit : canCreate);

  const finish = useCallback(
    (out: WebMapRecord, created: boolean) => {
      const doc = (checkWebMap(out.map) as { map?: WebMap }).map ?? out.map;
      setRecord({ ...out, map: doc, source: "saved", canEdit: out.canEdit ?? true });
      setSaved(doc);
      setBaseline(key);
      if (created) recordId.current = out.id;
      void reloadWebMaps();
      portal?.changed();
      onSaved?.(out, created);
      return out;
    },
    [key, reloadWebMaps, onSaved, portal],
  );
  const saveAs = useCallback(
    async (details: Partial<WebMapMeta>) => {
      if (!webMaps) throw new Error(t("webmap.cantSave"));
      const checked = checkWebMap(snapshot(details), t);
      if ("error" in checked) throw new Error(checked.error);
      return finish(await webMaps.create(checked.map), true);
    },
    [webMaps, snapshot, finish, t],
  );
  const save = useCallback(
    async (details: Partial<WebMapMeta> = {}) => {
      if (!webMaps) throw new Error(t("webmap.cantSave"));
      if (!record || record.source !== "saved") return saveAs(details);
      if (!record.canEdit) throw new Error(t("webmap.notOwner"));
      const checked = checkWebMap(snapshot(details), t);
      if ("error" in checked) throw new Error(checked.error);
      return finish(await webMaps.update(record.id, checked.map, record.revision), false);
    },
    [webMaps, record, snapshot, saveAs, finish, t],
  );

  const value = useMemo<WebMapSession>(
    () => ({
      id: record?.id ?? null,
      record,
      saved,
      layers,
      status,
      error,
      missing,
      dirty,
      canSave,
      canCreate,
      viewOnly,
      remove,
      snapshot,
      save,
      saveAs,
    }),
    [record, saved, layers, status, error, missing, dirty, canSave, canCreate, viewOnly, remove, snapshot, save, saveAs],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
