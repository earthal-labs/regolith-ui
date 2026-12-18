import type { Map as MapLibreMap } from "maplibre-gl";
import type { Translate } from "../i18n/core";

/** MapLibre's own interface text (control tooltips, popup close, gesture hints) in the interface language. */
export function mapLocale(t: Translate): Record<string, string> {
  return {
    "AttributionControl.ToggleAttribution": t("map.toggleAttribution"),
    "AttributionControl.MapFeedback": t("map.feedback"),
    "FullscreenControl.Enter": t("map.fullscreenEnter"),
    "FullscreenControl.Exit": t("map.fullscreenExit"),
    "GeolocateControl.FindMyLocation": t("map.findMe"),
    "GeolocateControl.LocationNotAvailable": t("map.locationUnavailable"),
    "Map.Title": t("map.label"),
    "Marker.Title": t("map.marker"),
    "NavigationControl.ResetBearing": t("map.resetNorth"),
    "NavigationControl.ZoomIn": t("map.zoomIn"),
    "NavigationControl.ZoomOut": t("map.zoomOut"),
    "Popup.Close": t("map.closePopup"),
    "CooperativeGesturesHandler.WindowsHelpText": t("map.gestureWindows"),
    "CooperativeGesturesHandler.MacHelpText": t("map.gestureMac"),
    "CooperativeGesturesHandler.MobileHelpText": t("map.gestureMobile"),
  };
}

// MapLibre writes control tooltips once, when a control is added. These buttons are relabelled in place when the
// language changes, so the open map keeps its view and layers.
const BUTTONS: [selector: string, key: string][] = [
  [".maplibregl-ctrl-zoom-in", "NavigationControl.ZoomIn"],
  [".maplibregl-ctrl-zoom-out", "NavigationControl.ZoomOut"],
  [".maplibregl-ctrl-compass", "NavigationControl.ResetBearing"],
  [".maplibregl-ctrl-attrib-button", "AttributionControl.ToggleAttribution"],
  [".maplibregl-ctrl-geolocate", "GeolocateControl.FindMyLocation"],
  [".maplibregl-ctrl-fullscreen", "FullscreenControl.Enter"],
  [".maplibregl-ctrl-shrink", "FullscreenControl.Exit"],
];

/** Relabel the open map's control buttons, and tell MapLibre the new strings for anything it writes later. */
export function relabelMap(map: MapLibreMap, strings: Record<string, string>): void {
  // MapLibre reads its strings from this table whenever it builds a control or a popup.
  const table = (map as unknown as { _locale?: Record<string, string> })._locale;
  if (table) Object.assign(table, strings);
  const root = map.getContainer();
  for (const [selector, key] of BUTTONS) {
    const text = strings[key];
    if (!text) continue;
    root.querySelectorAll<HTMLElement>(selector).forEach((b) => {
      b.title = text;
      b.setAttribute("aria-label", text);
    });
  }
}

type Expr = unknown;

/** Names a basemap reads its labels from: OpenMapTiles-style (`name`, `name:latin`, `name_en`) and Protomaps (`name`). */
const NAME_FIELDS = new Set(["name", "name:latin", "name:nonlatin", "name_en", "name:en", "name_int"]);

/** Whether a label expression reads a place name. */
function readsName(e: Expr): boolean {
  if (typeof e === "string") return [...e.matchAll(/\{([^}]+)\}/g)].some((m) => NAME_FIELDS.has(m[1]!));
  if (!Array.isArray(e)) return false;
  if (e[0] === "get" && typeof e[1] === "string") return NAME_FIELDS.has(e[1]);
  return e.some(readsName);
}

/** A `"{name:latin}\n{name:nonlatin}"` template as an expression, so it can sit inside one. */
function templateExpr(text: string): Expr {
  const parts: Expr[] = [];
  let at = 0;
  for (const m of text.matchAll(/\{([^}]+)\}/g)) {
    if (m.index! > at) parts.push(text.slice(at, m.index));
    parts.push(["coalesce", ["get", m[1]!], ""]);
    at = m.index! + m[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts.length === 1 ? ["to-string", parts[0]] : ["concat", ...parts];
}

/**
 * A label that reads a place name, made to prefer `name:<language>` where the tiles have it and to keep the basemap's
 * own label (which may show two scripts) where they don't. Labels that read no name (road numbers, heights) are kept.
 */
export function localizeTextField(field: Expr, language: string): Expr {
  // A rich-text label (`format`) can't sit inside `coalesce`; it keeps the basemap's choice.
  if (!readsName(field) || JSON.stringify(field).includes('"format"')) return field;
  return ["coalesce", ["get", `name:${language}`], typeof field === "string" ? templateExpr(field) : field];
}

const ORIGINAL = new WeakMap<MapLibreMap, Map<string, Expr>>();

/**
 * Show the basemap's place names in `language` where its tiles carry them (`name:de`, `name:fr` ...), falling back to
 * the basemap's own choice. Leaves the app's own layers (`regolith:*`) alone. Call again after a style change.
 */
export function localizeBasemapLabels(map: MapLibreMap, language: string): void {
  const style = map.getStyle?.();
  if (!style?.layers) return;
  let originals = ORIGINAL.get(map);
  if (!originals) ORIGINAL.set(map, (originals = new Map()));
  const code = language.split("-")[0]!.toLowerCase();
  for (const layer of style.layers) {
    if (layer.type !== "symbol" || layer.id.startsWith("regolith:")) continue;
    const field = (layer.layout as Record<string, unknown> | undefined)?.["text-field"];
    if (field === undefined) continue;
    if (!originals.has(layer.id)) originals.set(layer.id, field);
    const original = originals.get(layer.id);
    const next = localizeTextField(original, code);
    if (JSON.stringify(next) !== JSON.stringify(field)) map.setLayoutProperty(layer.id, "text-field", next as never);
  }
}

/** Forget the remembered label fields: the style was replaced. */
export function forgetBasemapLabels(map: MapLibreMap): void {
  ORIGINAL.delete(map);
}
