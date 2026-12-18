import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./Button";
import { useT } from "../i18n/I18n";

export interface DialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** The dialog's title, which also names it for screen readers. */
  heading: ReactNode;
  /** Buttons along the bottom, usually a `FormActions`. */
  footer?: ReactNode;
  /** "sm" 24rem, "md" 36rem (default), "lg" 56rem. */
  size?: "sm" | "md" | "lg";
  /** The dialog's content. */
  children?: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A modal dialog on the native `<dialog>` element: focus is trapped, Escape closes, focus returns afterwards. */
export function Dialog({ open, onClose, heading, footer, size = "md", children, className }: DialogProps) {
  const t = useT();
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
          <IconButton label={t("ui.close")} icon={<X size={18} aria-hidden="true" />} onClick={onClose} />
        </header>
        <div className="rgl-dialog__body">{children}</div>
        {footer ? <footer className="rgl-dialog__footer">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
