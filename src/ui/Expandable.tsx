import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";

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
  children: ReactNode;
  className?: string;
}

/**
 * A box of a set height: longer content fades out at the bottom with a View more button that opens it fully. Shorter
 * content keeps the same height, so a page laid out around it doesn't jump from one item to the next.
 */
export function Expandable({ height = "12rem", fit = "fixed", fill = false, fillReserve = 96, children, className }: ExpandableProps): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [open, setOpen] = useState(false);
  const [room, setRoom] = useState<number | null>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!fill) return;
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      setRoom(Math.floor(window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - fillReserve));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [fill, fillReserve]);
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
  const size = fill && room !== null ? `max(${height}, ${room}px)` : height;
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
        <button type="button" className="rgl-linkbutton rgl-expandable__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {open ? "View less" : "View more"}
          {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </button>
      ) : null}
    </div>
  );
}
