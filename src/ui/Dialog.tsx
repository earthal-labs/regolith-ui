import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  heading: ReactNode;
  footer?: ReactNode;
  /** "sm" 24rem, "md" 36rem (default), "lg" 56rem. */
  size?: "sm" | "md" | "lg";
  children?: ReactNode;
  className?: string;
}

/** A modal dialog on the native <dialog> element: focus is trapped, Escape closes, focus returns afterwards. */
export function Dialog({ open, onClose, heading, footer, size = "md", children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal?.();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={[`rgl-dialog rgl-dialog--${size}`, className].filter(Boolean).join(" ")}
      aria-labelledby={headingId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="rgl-dialog__inner">
        <header className="rgl-dialog__header">
          <h2 id={headingId} className="rgl-dialog__title">
            {heading}
          </h2>
          <button type="button" className="rgl-icon-button" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="rgl-dialog__body">{children}</div>
        {footer ? <footer className="rgl-dialog__footer">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
