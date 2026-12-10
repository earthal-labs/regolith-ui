import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";

export interface ExpandableProps {
  /** The height the content keeps while collapsed, e.g. "12rem". The box is this tall even when the text is shorter. */
  height?: string;
  /** "fixed" (default) keeps the box at `height` even for short text; "max" lets short text take only the room it needs. */
  fit?: "fixed" | "max";
  children: ReactNode;
  className?: string;
}

/**
 * A box of a set height: longer content fades out at the bottom with a View more button that opens it fully. Shorter
 * content keeps the same height, so a page laid out around it doesn't jump from one item to the next.
 */
export function Expandable({ height = "12rem", fit = "fixed", children, className }: ExpandableProps): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children]);
  const clipped = overflows && !open;
  return (
    <div className={["rgl-expandable", clipped ? "rgl-expandable--clipped" : "", className].filter(Boolean).join(" ")}>
      <div
        id={id}
        ref={ref}
        className="rgl-expandable__body"
        style={open ? (fit === "fixed" ? { minBlockSize: height } : undefined) : fit === "fixed" ? { blockSize: height } : { maxBlockSize: height }}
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
