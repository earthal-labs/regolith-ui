import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { CapIcon } from "../ui/CapIcon";

export interface NoticeProps {
  kind?: "info" | "success" | "warning" | "error";
  title?: ReactNode;
  /** Announce to screen readers when it appears. Default: errors assertively, others politely. */
  announce?: boolean;
  onDismiss?: () => void;
  children?: ReactNode;
  className?: string;
}

const ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle };

/** An inline message: information, success, a warning or an error. */
export function Notice({ kind = "info", title, announce = true, onDismiss, children, className }: NoticeProps) {
  const Icon = ICONS[kind];
  const role = !announce ? undefined : kind === "error" ? "alert" : "status";
  return (
    <div className={[`rgl-notice rgl-notice--${kind}`, className].filter(Boolean).join(" ")} role={role}>
      <CapIcon className="rgl-notice__icon">
        <Icon size={18} aria-hidden="true" />
      </CapIcon>
      <div className="rgl-notice__body">
        {title ? <p className="rgl-notice__title rgl-trim">{title}</p> : null}
        {children ? <div className="rgl-trim">{children}</div> : null}
      </div>
      {onDismiss ? (
        <button type="button" className="rgl-button rgl-button--quiet" onClick={onDismiss}>
          Dismiss
        </button>
      ) : null}
    </div>
  );
}

export interface LoaderProps {
  label?: string;
  /** Inline (small, next to text) or block (centred). */
  variant?: "inline" | "block";
  className?: string;
}

/** A spinner with a text label that screen readers announce. */
export function Loader({ label = "Loading", variant = "block", className }: LoaderProps) {
  return (
    <div className={[`rgl-loader rgl-loader--${variant}`, className].filter(Boolean).join(" ")} role="status">
      <span className="rgl-loader__spinner" aria-hidden="true" />
      <span className="rgl-loader__label">{label}&hellip;</span>
    </div>
  );
}
