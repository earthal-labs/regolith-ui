import { Minimize2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePortolan } from "../context/PortolanContext";
import { Button, IconButton } from "../ui/Button";
import { isNarrowScreen, NARROW_SCREEN, useMediaQuery } from "../ui/media";
import { PHONE_SHEET_EVENT } from "../ui/phoneSheet";
import { useT } from "../i18n/I18n";

export type OverlayPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface MapOverlayProps {
  /** The corner of the map it sits in. Default "top-left". */
  position?: OverlayPosition;
  /** Draw the default card background. Default true. */
  card?: boolean;
  /**
   * What the card holds, such as "Legend". With a label the card folds to a small button with this text, so it never
   * hides the map for good: folded from the start on phones, open on larger screens (see `defaultOpen`).
   */
  label?: string;
  /** An icon for the folded button. Give it `aria-hidden`. */
  icon?: ReactNode;
  /** Start open. Default: open on screens wider than a phone, folded on phones. Needs `label`. */
  defaultOpen?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** What the card holds. */
  children?: ReactNode;
}

/**
 * Places content in a corner of the map, stacked with MapLibre's own controls so nothing overlaps.
 * Give it a `label` and the card folds to a button: phones start folded, so a legend or a panel never covers the map.
 * Must be inside a `<PortolanProvider>` with a loaded `<Map>`.
 */
export function MapOverlay({ position = "top-left", card = true, label, icon, defaultOpen, className, children }: MapOverlayProps) {
  const t = useT();
  const { map } = usePortolan();
  const node = useMemo(() => (typeof document === "undefined" ? null : document.createElement("div")), []);
  const foldable = card && !!label;
  const narrow = useMediaQuery(NARROW_SCREEN);
  const [open, setOpen] = useState(() => defaultOpen ?? !isNarrowScreen());
  const id = useId();
  const focusNext = useRef(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const foldButton = useRef<HTMLButtonElement>(null);
  const folded = foldable && !open;

  // Crossing the phone breakpoint (rotating, resizing) starts over: folded on a phone, open on a larger screen.
  const firstNarrow = useRef(narrow);
  useEffect(() => {
    if (narrow === firstNarrow.current) return;
    firstNarrow.current = narrow;
    setOpen(defaultOpen ?? !narrow);
  }, [narrow, defaultOpen]);

  // Phones have room for one sheet: an open card folds when a panel or the feature sheet opens.
  useEffect(() => {
    if (!foldable || !open) return;
    const onSheet = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id && isNarrowScreen()) setOpen(false);
    };
    window.addEventListener(PHONE_SHEET_EVENT, onSheet);
    return () => window.removeEventListener(PHONE_SHEET_EVENT, onSheet);
  }, [foldable, open, id]);

  const toggle = (next: boolean) => {
    focusNext.current = true;
    setOpen(next);
    if (next && isNarrowScreen()) window.dispatchEvent(new CustomEvent(PHONE_SHEET_EVENT, { detail: id }));
  };

  useEffect(() => {
    if (!node) return;
    node.className = ["maplibregl-ctrl", "rgl-overlay", card && !folded ? "rgl-overlay--card" : "", folded ? "rgl-overlay--folded" : "", className ?? ""]
      .filter(Boolean)
      .join(" ");
  }, [node, card, folded, className]);

  // Escape folds an open card, from anywhere inside it.
  useEffect(() => {
    if (!node || !foldable || !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      toggle(false);
    };
    node.addEventListener("keydown", onKey);
    return () => node.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node, foldable, open]);

  useEffect(() => {
    if (!map || !node) return;
    const corner = map.getContainer().querySelector(`.maplibregl-ctrl-${position}`);
    if (!corner) return;
    if (position.startsWith("bottom")) corner.prepend(node);
    else corner.append(node);
    // A card taller than its room scrolls: then the keyboard must be able to reach it and scroll it too.
    const fit = () => {
      if (node.classList.contains("rgl-overlay--card") && node.scrollHeight > node.clientHeight + 1) node.tabIndex = 0;
      else node.removeAttribute("tabindex");
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(node);
    for (const child of Array.from(node.children)) observer?.observe(child);
    const mutations = typeof MutationObserver === "undefined" ? null : new MutationObserver(fit);
    mutations?.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => {
      observer?.disconnect();
      mutations?.disconnect();
      node.remove();
    };
  }, [map, node, position]);

  // After the reader folds or opens the card, focus follows to the button that undoes it.
  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    (open ? foldButton : openButton).current?.focus({ preventScroll: true });
  }, [open]);

  if (!map || !node) return null;
  if (folded) {
    return createPortal(
      <Button ref={openButton} size="sm" icon={icon} aria-expanded={false} className="rgl-overlay__open" onClick={() => toggle(true)}>
        {label}
      </Button>,
      node,
    );
  }
  return createPortal(
    <>
      {foldable ? (
        <IconButton
          ref={foldButton}
          size="sm"
          label={t("overlay.hide", { name: label! })}
          aria-expanded={true}
          icon={<Minimize2 size={14} aria-hidden="true" />}
          className="rgl-overlay__fold"
          onClick={() => toggle(false)}
        />
      ) : null}
      {children}
    </>,
    node,
  );
}
