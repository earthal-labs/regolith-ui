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
    // A card taller than its room scrolls: then the keyboard must be able to reach it and scroll it too.
    const fit = () => {
      if (card && node.scrollHeight > node.clientHeight + 1) node.tabIndex = 0;
      else node.removeAttribute("tabindex");
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(node);
    for (const child of Array.from(node.children)) observer?.observe(child);
    const mutations = typeof MutationObserver === "undefined" ? null : new MutationObserver(fit);
    mutations?.observe(node, { childList: true, subtree: true });
    return () => {
      observer?.disconnect();
      mutations?.disconnect();
      node.remove();
    };
  }, [map, node, position, card, className]);

  return map && node ? createPortal(children, node) : null;
}
