import { useEffect, useMemo, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePortolan } from "../context/PortolanContext";

export type OverlayPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface MapOverlayProps {
  position?: OverlayPosition;
  /** Draw the default card background. Default true. */
  card?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * Places content in a corner of the map, stacked with MapLibre's own controls so nothing overlaps.
 * Must be inside a <PortolanProvider> with a loaded <Map>.
 */
export function MapOverlay({ position = "top-left", card = true, className, children }: MapOverlayProps) {
  const { map } = usePortolan();
  const node = useMemo(() => (typeof document === "undefined" ? null : document.createElement("div")), []);

  useEffect(() => {
    if (!map || !node) return;
    node.className = ["maplibregl-ctrl", "rgl-overlay", card ? "rgl-overlay--card" : "", className ?? ""].filter(Boolean).join(" ");
    const corner = map.getContainer().querySelector(`.maplibregl-ctrl-${position}`);
    if (!corner) return;
    if (position.startsWith("bottom")) corner.prepend(node);
    else corner.append(node);
    return () => node.remove();
  }, [map, node, position, card, className]);

  return map && node ? createPortal(children, node) : null;
}
