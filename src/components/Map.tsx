import * as maplibregl from "maplibre-gl";
import type { LngLatLike, MapOptions, StyleSpecification } from "maplibre-gl";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Loader } from "../layout/feedback";
import { registerProtocols } from "../protocols";
import type { BBox } from "../catalog/types";
import { useT } from "../i18n/I18n";
import { useBasemaps } from "../basemaps/BasemapContext";
import { forgetBasemapLabels, localizeBasemapLabels, mapLocale, relabelMap } from "./mapLocale";

/** OpenFreeMap's light basemap: free, no key, OpenStreetMap data. */
export const DEFAULT_BASEMAP = "https://tiles.openfreemap.org/styles/positron";

/** A plain background with no basemap data, used for `basemap={null}` and when the basemap fails to load. */
export const BLANK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#eef1f5" } }],
};

export interface MapProps {
  /**
   * Basemap style URL or object; `null` for none. Default: the app's default basemap (`BasemapProvider`), else
   * OpenFreeMap Positron.
   * If it fails to load, the map falls back to a blank background so data still draws.
   * Changing it after mount is not supported in v0.
   */
  basemap?: string | StyleSpecification | null;
  /** Where the map opens, as [longitude, latitude]. Default [-98, 39]. `bounds` wins when given. */
  center?: LngLatLike;
  /** The opening zoom. Default 3. */
  zoom?: number;
  /** Fit to these bounds at start; takes precedence over center/zoom. */
  bounds?: BBox;
  /** Accessible name for the map region. */
  label?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** Inline styles on the outer element. */
  style?: CSSProperties;
  /** Built-in map controls. Zoom and scale are on by default; fullscreen and "my location" are opt-in. */
  controls?: {
    zoom?: boolean;
    scale?: boolean | "metric" | "imperial";
    fullscreen?: boolean;
    geolocate?: boolean;
    /** Start the attribution (the "i" button) open. Default false: collapsed, so it doesn't cover a phone-sized map. */
    attributionOpen?: boolean;
  };
  /** Extra MapLibre options. */
  options?: Partial<MapOptions>;
  /** Called with the map once its style has loaded. */
  onLoad?: (map: maplibregl.Map) => void;
  /** Layer components and anything else that needs the map. Rendered once the map has loaded. */
  children?: ReactNode;
}

function readBounds(map: maplibregl.Map): BBox {
  const b = map.getBounds();
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
}

/** A MapLibre map wired to the surrounding `<PortolanProvider>`. */
export function Map({
  basemap: basemapProp,
  center = [-98, 39],
  zoom = 3,
  bounds,
  label: labelGiven,
  className,
  style,
  options,
  controls = {},
  onLoad,
  children,
}: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const { setMap, setViewBBox, transformRequest: requestHook, basemap: chosenBasemap, setBasemap, map: liveMap, catalog } = usePortolan();
  const setting = useBasemaps();
  const transformRequest = setting ? setting.guard(requestHook) : requestHook;
  const settingReady = setting?.ready ?? true;
  const t = useT();
  const label = labelGiven ?? t("map.label");
  // Place names follow the catalog's language when it names one (a translated catalog), else the interface's.
  const labelLanguage = catalog?.language?.code ?? t.locale ?? "en";
  const labelLanguageRef = useRef(labelLanguage);
  labelLanguageRef.current = labelLanguage;
  const [loaded, setLoaded] = useState(false);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;

  useEffect(() => {
    if (!container.current || !settingReady) return;
    registerProtocols();
    // The app's default basemap, unless this map was given its own. One that loads in parts starts blank and swaps in.
    const option = basemapProp === undefined && setting ? setting.options.find((o) => o.id === setting.defaultId) : undefined;
    const start = basemapProp !== undefined ? basemapProp : option ? (typeof option.style === "function" ? BLANK_STYLE : option.style) : DEFAULT_BASEMAP;
    if (option && typeof option.style === "function") {
      void setting!.styleOf(option).then(
        (style) => setBasemap(style, option.id),
        (e: unknown) => console.warn("[regolith-ui] basemap failed to load; using a blank background.", e),
      );
    }
    const map = new maplibregl.Map({
      container: container.current,
      style: start ?? BLANK_STYLE,
      center,
      zoom,
      ...(bounds ? { bounds: bounds as [number, number, number, number], fitBoundsOptions: { padding: 24 } } : {}),
      transformRequest,
      attributionControl: { compact: true },
      locale: mapLocale(t),
      ...options,
    });
    // Each style (the first, and every basemap swap) gets its place names in the reader's language.
    map.on("style.load", () => {
      forgetBasemapLabels(map);
      localizeBasemapLabels(map, labelLanguageRef.current);
    });
    const { zoom: showZoom = true, scale = true, fullscreen = false, geolocate = false, attributionOpen = false } = controls;
    if (showZoom) map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    if (fullscreen) map.addControl(new maplibregl.FullscreenControl({ container: container.current.parentElement ?? undefined }), "top-right");
    if (geolocate) map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: false }, showUserLocation: true }), "top-right");
    if (scale) map.addControl(new maplibregl.ScaleControl({ unit: scale === "imperial" ? "imperial" : "metric" }), "bottom-left");
    // MapLibre opens the compact attribution the first time it has text. Close it that once; the "i" button reopens it.
    const collapseAttribution = () => {
      const attrib = map.getContainer().querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show");
      if (!attrib) return;
      attrib.classList.remove("maplibregl-compact-show");
      attrib.removeAttribute("open");
      map.off("styledata", collapseAttribution);
      map.off("sourcedata", collapseAttribution);
    };
    if (!attributionOpen) {
      map.on("styledata", collapseAttribution);
      map.on("sourcedata", collapseAttribution);
    }
    let fellBack = false;
    map.on("error", (e) => {
      // A basemap that can't load would block the whole map; fall back to a blank one.
      if (!fellBack && !map.loaded() && !map.isStyleLoaded()) {
        fellBack = true;
        console.warn("[regolith-ui] basemap failed to load; using a blank background.", e.error);
        map.setStyle(BLANK_STYLE, { diff: false });
      }
    });
    const onMove = () => setViewBBox(readBounds(map));
    map.on("moveend", onMove);
    // Start the app's layers as soon as the basemap's style is in, not after MapLibre's "load" (which waits for every
    // basemap tile): on a slow phone that wait held the data back for seconds behind a grey map.
    let ready = false;
    const onReady = () => {
      if (ready) return;
      ready = true;
      map.off("styledata", onStyle);
      setMap(map);
      setViewBBox(readBounds(map));
      setLoaded(true);
      onLoadRef.current?.(map);
    };
    const onStyle = () => {
      if (map.isStyleLoaded()) onReady();
    };
    map.on("styledata", onStyle);
    map.once("load", onReady);
    return () => {
      setLoaded(false);
      setMap(null);
      map.remove();
    };
    // The map is created once (when the basemap setting is known); later prop changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingReady]);

  // A language change relabels the open map: its buttons and its place names.
  useEffect(() => {
    if (!liveMap) return;
    relabelMap(liveMap, mapLocale(t));
    if (liveMap.isStyleLoaded()) localizeBasemapLabels(liveMap, labelLanguage);
  }, [liveMap, t, labelLanguage]);

  // A changed basemap setting (online basemaps switched off) applies to the open map's requests too.
  useEffect(() => {
    liveMap?.setTransformRequest(transformRequest ?? ((url: string) => ({ url })));
  }, [liveMap, transformRequest]);

  // Swap the basemap when one is chosen at run time, carrying over every regolith layer and source.
  useEffect(() => {
    if (!liveMap || chosenBasemap === undefined) return;
    liveMap.setStyle(chosenBasemap ?? BLANK_STYLE, {
      diff: false,
      transformStyle: (previous, next) => {
        if (!previous) return next;
        const ourSources = Object.fromEntries(Object.entries(previous.sources).filter(([id]) => id.startsWith("regolith:")));
        const ourLayers = previous.layers.filter((l) => l.id.startsWith("regolith:"));
        const firstLabel = next.layers.findIndex((l) => l.type === "symbol");
        const layers = [...next.layers];
        layers.splice(firstLabel < 0 ? layers.length : firstLabel, 0, ...ourLayers);
        return { ...next, sources: { ...next.sources, ...ourSources }, layers };
      },
    });
  }, [liveMap, chosenBasemap]);

  return (
    <div className={["rgl-map", className].filter(Boolean).join(" ")} style={style}>
      <div ref={container} className="rgl-map__canvas" role="region" aria-label={label} />
      {loaded ? (
        children
      ) : (
        <div className="rgl-map__loading">
          <Loader label={t("map.loading")} variant="inline" />
        </div>
      )}
    </div>
  );
}
