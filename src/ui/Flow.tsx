import { ChevronLeft } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export interface FlowProps {
  /** Shown when nothing is opened. */
  children: ReactNode;
  /** A drilled-in view; when set it replaces the main view, with a Back button. */
  detail?: ReactNode;
  /** Title of the drilled-in view, shown beside Back. */
  detailTitle?: ReactNode;
  onBack: () => void;
  backLabel?: string;
}

/** Drill in from a list to one item's view and back, in place (like a panel flow). Focus moves with the reader. */
export function Flow({ children, detail, detailTitle, onBack, backLabel = "Back" }: FlowProps) {
  const backRef = useRef<HTMLButtonElement>(null);
  const opened = detail !== undefined && detail !== null;
  useEffect(() => {
    if (opened) backRef.current?.focus();
  }, [opened]);
  if (!opened) return <>{children}</>;
  return (
    <div className="rgl-flow">
      <div className="rgl-flow__bar">
        <button ref={backRef} type="button" className="rgl-button rgl-button--quiet rgl-button--icon" onClick={onBack}>
          <ChevronLeft size={16} aria-hidden="true" />
          {backLabel}
        </button>
        {detailTitle ? <span className="rgl-flow__title">{detailTitle}</span> : null}
      </div>
      {detail}
    </div>
  );
}
