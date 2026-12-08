import { ChevronLeft } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";

export interface FlowProps {
  /** Shown when nothing is opened. */
  children: ReactNode;
  /** A drilled-in view; when set it replaces the main view, with a Back button. */
  detail?: ReactNode;
  /** Title of the drilled-in view, shown beside Back. */
  detailTitle?: ReactNode;
  onBack: () => void;
  backLabel?: string;
  className?: string;
}

/** Drill in from a list to one item's view and back, in place (like a panel flow). Focus moves with the reader. */
export function Flow({ children, detail, detailTitle, onBack, backLabel = "Back", className }: FlowProps) {
  const backRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const opened = detail !== undefined && detail !== null;
  useLayoutEffect(() => {
    if (opened) {
      // Remember what opened the detail view, so Back can return focus there.
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      backRef.current?.focus();
    } else if (opener.current?.isConnected) {
      opener.current.focus();
      opener.current = null;
    }
  }, [opened]);
  return (
    <div className={["rgl-flow", className].filter(Boolean).join(" ")}>
      {/* The main view stays mounted while hidden, so its search, scroll and open groups survive a round trip. */}
      <div hidden={opened}>{children}</div>
      {opened ? (
        <div className="rgl-flow__detail">
          <div className="rgl-flow__bar">
            <button ref={backRef} type="button" className="rgl-button rgl-button--quiet" onClick={onBack}>
              <ChevronLeft size={16} aria-hidden="true" />
              {backLabel}
            </button>
            {detailTitle ? <span className="rgl-flow__title">{detailTitle}</span> : null}
          </div>
          {detail}
        </div>
      ) : null}
    </div>
  );
}
