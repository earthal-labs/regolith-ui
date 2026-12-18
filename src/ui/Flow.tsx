import { ChevronLeft } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "./Button";
import { useT } from "../i18n/I18n";

export interface FlowProps {
  /** Shown when nothing is opened. */
  children: ReactNode;
  /** A drilled-in view; when set it replaces the main view, with a Back button. */
  detail?: ReactNode;
  /** Title of the drilled-in view, shown beside Back. */
  detailTitle?: ReactNode;
  /** Called by the back button at the top. */
  onBack: () => void;
  /** Text of the back button. Default "Back". */
  backLabel?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Drill in from a list to one item's view and back, in place (like a panel flow). Focus moves with the reader. */
export function Flow({ children, detail, detailTitle, onBack, backLabel: backLabelGiven, className }: FlowProps) {
  const t = useT();
  const backLabel = backLabelGiven ?? t("ui.back");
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
            <Button variant="quiet" ref={backRef} onClick={onBack} icon={<ChevronLeft size={16} aria-hidden="true" className="rgl-mirror" />}>
              {backLabel}
            </Button>
            {detailTitle ? <span className="rgl-flow__title">{detailTitle}</span> : null}
          </div>
          {detail}
        </div>
      ) : null}
    </div>
  );
}
