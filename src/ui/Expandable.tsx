import { Button } from "./Button";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { useT } from "../i18n/I18n";

/** Room the View more button takes under the box: its height and the gap above it. */
const TOGGLE = 40;

export interface ExpandableProps {
  /** The height the content keeps while collapsed, e.g. "12rem". With `fill` this is the least it gets. */
  height?: string;
  /** "fixed" (default) keeps the box at `height` even for short text; "max" lets short text take only the room it needs. */
  fit?: "fixed" | "max";
  /**
   * Grow the collapsed box down to the bottom of the window (less `fillReserve` pixels for what sits under it), so a
   * page laid out around it ends with the window instead of leaving an empty band. Never shorter than `height`.
   */
  fill?: boolean;
  /** Pixels kept free under the box when filling: the View more button, the card's padding, the page's. Default 96. */
  fillReserve?: number;
  /**
   * With `fill`: end with this element instead of the window, when it stands beside the box (a page's side column), so
   * the box's card and the column end together. Returns null (or an element below the box, as on phones) to use the
   * window. The View more button's room is added when needed.
   */
  fillTo?: (box: HTMLElement) => HTMLElement | null | undefined;
  /** With `fillTo`: pixels between the box and the foot of its card (padding and border). Default 25. */
  fillToReserve?: number;
  /** The content to fold. */
  children: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A box of a set height: longer content fades out at the bottom with a View more button that opens it fully. Shorter
 * content keeps the same height, so a page laid out around it doesn't jump from one item to the next.
 */
export function Expandable({
  height = "12rem",
  fit = "fixed",
  fill = false,
  fillReserve = 96,
  fillTo,
  fillToReserve = 25,
  children,
  className,
}: ExpandableProps): ReactElement {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [open, setOpen] = useState(false);
  const [room, setRoom] = useState<number | null>(null);
  // Filling to a side column: the room is the column's, less the View more button's when the text overflows.
  const [toSide, setToSide] = useState(false);
  const id = useId();
  useLayoutEffect(() => {
    if (!fill) return;
    const el = ref.current;
    const beside = el ? fillTo?.(el) : null;
    const measure = () => {
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const side = beside?.getBoundingClientRect();
      const nextToSide = !!side && side.top < top;
      setToSide(nextToSide);
      setRoom(Math.floor(nextToSide ? side!.bottom - top - fillToReserve : window.innerHeight - (top + window.scrollY) - fillReserve));
    };
    measure();
    window.addEventListener("resize", measure);
    const ro = beside && typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (beside) ro?.observe(beside);
    return () => {
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [fill, fillReserve, fillTo, fillToReserve]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children, room]);
  const size = fill && room !== null ? `max(${height}, ${toSide && overflows ? room - TOGGLE : room}px)` : height;
  const clipped = overflows && !open;
  return (
    <div className={["rgl-expandable", clipped ? "rgl-expandable--clipped" : "", className].filter(Boolean).join(" ")}>
      <div
        id={id}
        ref={ref}
        className="rgl-expandable__body"
        style={open ? (fit === "fixed" ? { minBlockSize: size } : undefined) : fit === "fixed" ? { blockSize: size } : { maxBlockSize: size }}
      >
        {children}
      </div>
      {overflows || open ? (
        <Button
          variant="link"
          className="rgl-expandable__toggle"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          iconEnd={open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        >
          {open ? t("ui.viewLess") : t("ui.viewMore")}
        </Button>
      ) : fill && fit === "fixed" && !toSide ? (
        // Filling the window: the button's room is kept while there is no button, so what follows the box stays where it
        // is when longer text arrives (or on the next item).
        <span className="rgl-expandable__room" aria-hidden="true" />
      ) : null}
    </div>
  );
}
