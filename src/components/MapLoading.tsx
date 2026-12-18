import { useEffect, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Loader } from "../layout/feedback";
import { MapOverlay, type OverlayPosition } from "../layout/MapOverlay";
import { useT } from "../i18n/I18n";

export interface MapLoadingProps {
  /** Corner of the map. Default top-left. */
  position?: OverlayPosition;
  /** Wait this long (ms) before showing, so quick loads never flash it. Default 400. */
  delay?: number;
}

/**
 * A small "Loading…" pill over the map while layers are still fetching: MapLibre tiles, and anything a layer reports
 * through `setLayerLoading` (animation frames, items). Shown only after `delay`, and announced politely.
 */
export function MapLoading({ position = "top-left", delay = 400 }: MapLoadingProps): ReactElement | null {
  const { map, loadingLayers, visible } = usePortolan();
  const t = useT();
  const [tiles, setTiles] = useState(false);
  const [shown, setShown] = useState(false);

  // MapLibre has no single "loading changed" event, so check on its data events and while anything is pending.
  useEffect(() => {
    if (!map) return;
    const check = () => setTiles(visible.length > 0 && !map.areTilesLoaded());
    check();
    map.on("dataloading", check);
    map.on("data", check);
    map.on("idle", check);
    const poll = setInterval(check, 500);
    return () => {
      clearInterval(poll);
      map.off("dataloading", check);
      map.off("data", check);
      map.off("idle", check);
    };
  }, [map, visible.length]);

  const busy = tiles || loadingLayers.some((id) => visible.includes(id));
  useEffect(() => {
    if (!busy) {
      const t = setTimeout(() => setShown(false), 150);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(t);
  }, [busy, delay]);

  if (!map || !shown) return null;
  return (
    <MapOverlay position={position} className="rgl-maploading">
      <Loader label={t("map.loadingData")} variant="inline" />
    </MapOverlay>
  );
}
