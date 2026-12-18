import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { CapIcon } from "../ui/CapIcon";
import { Skeleton } from "../ui/Skeleton";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";

export interface NoticeProps {
  /** Its colour and icon. Default "info". */
  kind?: "info" | "success" | "warning" | "error";
  /** A bold first line. */
  title?: ReactNode;
  /** Announce to screen readers when it appears. Default: errors assertively, others politely. */
  announce?: boolean;
  /** Show a close button that calls this. */
  onDismiss?: () => void;
  /** The message. */
  children?: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle };

/** An inline message: information, success, a warning or an error. */
export function Notice({ kind = "info", title, announce = true, onDismiss, children, className }: NoticeProps) {
  const t = useT();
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
        <Button variant="quiet" onClick={onDismiss}>
          {t("toast.dismiss")}
        </Button>
      ) : null}
    </div>
  );
}

export interface LoaderProps {
  /** What screen readers hear, without the dots. Default "Loading". */
  label?: string;
  /**
   * "block" (default) for a panel or page whose content is on its way: placeholder lines in the shape of text, the
   * same as every list and card while it loads. "inline" for a short wait beside text or over a map: a small spinner
   * and the label.
   */
  variant?: "inline" | "block";
  /** Placeholder lines for "block". Default 4. */
  lines?: number;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The library's one loading pattern: content on its way shows placeholders in its own shape (Skeleton), and a
 * spinner appears only inside a control (a button, a field) or as a short note over a map. Either way the label is
 * announced to screen readers.
 */
export function Loader({ label: labelGiven, variant = "block", lines = 4, className }: LoaderProps) {
  const t = useT();
  const label = labelGiven ?? t("ui.loading");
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
