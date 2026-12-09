import { useEffect, useState } from "react";

/** Phone-sized screens, the same breakpoint as the stylesheet's `@media (max-width: 720px)`. */
export const NARROW_SCREEN = "(max-width: 720px)";

/** Whether a media query matches now; false outside a browser. */
export function matches(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

export const isNarrowScreen = (): boolean => matches(NARROW_SCREEN);
export const prefersReducedMotion = (): boolean => matches("(prefers-reduced-motion: reduce)");

/** Whether a media query matches, following changes (rotation, resizing). */
export function useMediaQuery(query: string): boolean {
  const [on, setOn] = useState(() => matches(query));
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, [query]);
  return on;
}
