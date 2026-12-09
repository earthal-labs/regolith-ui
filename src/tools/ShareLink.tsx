import { Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
 * so a link opens the same view. Renders nothing.
 */
export function UrlStateSync() {
  const { map, visible, setVisible, time, setTime, status } = usePortolan();
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current || !map || status !== "ready") return;
    restored.current = true;
    const state = parseHash(window.location.hash);
    if (state.zoom !== undefined) map.jumpTo({ zoom: state.zoom, center: [state.lng!, state.lat!] });
    if (state.layers) {
      for (const id of visible) if (!state.layers.includes(id)) setVisible(id, false);
      for (const id of state.layers) setVisible(id, true);
    }
    if (state.time) setTime(state.time);
  }, [map, status, visible, setVisible, setTime]);

  useEffect(() => {
    if (!map) return;
    const write = () => {
      if (!restored.current) return;
      const c = map.getCenter();
      history.replaceState(null, "", formatHash({ zoom: map.getZoom(), lat: c.lat, lng: c.lng, layers: visible, time: time ?? undefined }));
    };
    write();
    map.on("moveend", write);
    return () => {
      map.off("moveend", write);
    };
  }, [map, visible, time]);

  return null;
}

export interface ShareButtonProps {
  label?: string;
  className?: string;
}

/** Copy a link to the current view. Pair it with <UrlStateSync /> so the link restores the view. */
export function ShareButton({ label = "Copy link to this view", className }: ShareButtonProps) {
  const [status, setStatus] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={["rgl-button", className].filter(Boolean).join(" ")}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(window.location.href);
            setStatus("Link copied.");
          } catch {
            setStatus("Couldn't copy. Copy the address from the browser's address bar.");
          }
        }}
      >
        <Link2 size={16} aria-hidden="true" />
        <span className="rgl-button__text">{label}</span>
      </button>
      <span className="rgl-share__status" role="status">
        {status}
      </span>
    </>
  );
}
