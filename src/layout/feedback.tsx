import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { CapIcon } from "../ui/CapIcon";
import { Skeleton } from "../ui/Skeleton";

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
  /**
   * "block" (default) for a panel or page whose content is on its way: placeholder lines in the shape of text, the
   * same as every list and card while it loads. "inline" for a short wait beside text or over a map: a small spinner
   * and the label.
   */
  variant?: "inline" | "block";
  /** Placeholder lines for "block". Default 4. */
  lines?: number;
  className?: string;
}

/**
 * The library's one loading pattern (v0.24): content on its way shows placeholders in its own shape (Skeleton), and a
 * spinner appears only inside a control (a button, a field) or as a short note over a map. Either way the label is
 * announced to screen readers.
 */
export function Loader({ label = "Loading", variant = "block", lines = 4, className }: LoaderProps) {
  if (variant === "block")
    return (
      <div className={["rgl-loader rgl-loader--block", className].filter(Boolean).join(" ")} role="status">
        <span className="rgl-visually-hidden">{label}&hellip;</span>
        <Skeleton lines={lines} />
      </div>
    );
  return (
    <div className={["rgl-loader rgl-loader--inline", className].filter(Boolean).join(" ")} role="status">
      <span className="rgl-loader__spinner" aria-hidden="true" />
      <span className="rgl-loader__label">{label}&hellip;</span>
    </div>
  );
}
