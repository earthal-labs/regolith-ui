import { Check, Link2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { useCopy } from "../ui/useCopy";
import { usePortolan } from "../context/PortolanContext";

interface UrlState {
  zoom?: number;
  lat?: number;
  lng?: number;
  layers?: string[];
  time?: string;
}

/** Read `#map=zoom/lat/lng&layers=a,b&time=...` from a URL hash. */
export function parseHash(hash: string): UrlState {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const state: UrlState = {};
  const map = params.get("map")?.split("/").map(Number);
  if (map && map.length === 3 && map.every(Number.isFinite)) [state.zoom, state.lat, state.lng] = map as [number, number, number];
  const layers = params.get("layers");
  if (layers) state.layers = layers.split(",").filter(Boolean);
  const time = params.get("time");
  if (time) state.time = time;
  return state;
}

export function formatHash(state: UrlState): string {
  const params = new URLSearchParams();
  if (state.zoom !== undefined && state.lat !== undefined && state.lng !== undefined)
    params.set("map", `${state.zoom.toFixed(2)}/${state.lat.toFixed(5)}/${state.lng.toFixed(5)}`);
  if (state.layers?.length) params.set("layers", state.layers.join(","));
  if (state.time) params.set("time", state.time);
  return `#${params.toString().replace(/%2F/g, "/").replace(/%2C/g, ",").replace(/%3A/g, ":")}`;
}

/**
 * Keeps the map view, visible layers and time in the page URL's hash, and restores them on load,
 * so a link opens the same view. Renders nothing. Put it outside `<Map>`: the map renders its children only after the
 * basemap loads, and layers must be restored before anyone can switch one.
 */
export function UrlStateSync() {
  const { map, visible, setVisible, time, setTime, status } = usePortolan();
  const restored = useRef(false);
  const layersRestored = useRef(false);

  // Layers and time come back as soon as the catalog is ready, before anything can be switched in the layer list. When
  // this waited for the map as well, a layer switched off while the basemap loaded came back on (v0.11.0).
  useEffect(() => {
    if (layersRestored.current || status !== "ready") return;
    layersRestored.current = true;
    const state = parseHash(window.location.hash);
    if (state.layers) {
      for (const id of visible) if (!state.layers.includes(id)) setVisible(id, false);
      for (const id of state.layers) setVisible(id, true);
    }
    if (state.time) setTime(state.time, { keepPlaying: true });
  }, [status, visible, setVisible, setTime]);

  // The view needs the map.
  useEffect(() => {
    if (restored.current || !map || !layersRestored.current) return;
    restored.current = true;
    const state = parseHash(window.location.hash);
    if (state.zoom !== undefined) map.jumpTo({ zoom: state.zoom, center: [state.lng!, state.lat!] });
  }, [map, status]);

  // Browsers cap history.replaceState (Safari throws after 100 calls in 10 seconds), and an animation changes the time
  // several times a second. So the URL is written at most once a second, only when it changes, and never throws.
  const last = useRef({ at: 0, hash: "" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ visible, time });
  latest.current = { visible, time };
  const write = useRef(() => {});
  useEffect(() => {
    if (!map) return;
    const writeNow = () => {
      timer.current = null;
      if (!restored.current) return;
      const c = map.getCenter();
      const { visible: layers, time: t } = latest.current;
      const hash = formatHash({ zoom: map.getZoom(), lat: c.lat, lng: c.lng, layers, time: t ?? undefined });
      if (hash === last.current.hash) return;
      last.current = { at: Date.now(), hash };
      try {
        history.replaceState(history.state, "", hash);
      } catch {
        // Rate-limited or not allowed here: the next write catches up.
      }
    };
    write.current = () => {
      if (timer.current) return;
      timer.current = setTimeout(writeNow, Math.max(0, URL_WRITE_INTERVAL - (Date.now() - last.current.at)));
    };
    const onMove = () => write.current();
    map.on("moveend", onMove);
    return () => {
      map.off("moveend", onMove);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      write.current = () => {};
    };
  }, [map]);
  useEffect(() => {
    write.current();
  }, [map, visible, time]);

  return null;
}

const URL_WRITE_INTERVAL = 1000;

export interface ShareButtonProps {
  label?: string;
  className?: string;
}

/**
 * Copy a link to the current view. Pair it with <UrlStateSync /> so the link restores the view. On success the button
 * itself shows it (a tick, a success colour) for a moment: no text appears beside it, so nothing moves.
 */
export function ShareButton({ label = "Copy link to this view", className }: ShareButtonProps) {
  const { copy, copied } = useCopy();
  return (
    <>
      <button
        type="button"
        className={["rgl-button", copied ? "rgl-button--done" : "", className].filter(Boolean).join(" ")}
        onClick={() => void copy(window.location.href, "Link to this view")}
      >
        {copied ? <Check size={16} aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}
        <span className="rgl-button__text">{label}</span>
      </button>
      <span className="rgl-visually-hidden" role="status">
        {copied ? "Link copied" : ""}
      </span>
    </>
  );
}
