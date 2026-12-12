import { useState, type ReactElement, type ReactNode } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";

export interface CatalogUpdateNoticeProps {
  /** "notice" (default): a dismissible info notice. "inline": a quiet line of text, e.g. for a header. */
  variant?: "notice" | "inline";
  /** The message. Default "Newer data loaded". */
  message?: ReactNode;
  /** Format the update time. Default: local hours and minutes. */
  formatTime?: (date: Date) => string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const defaultFormat = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Tells people, quietly, that a catalog refresh brought newer data. Shows nothing until one has. */
export function CatalogUpdateNotice({
  variant = "notice",
  message = "Newer data loaded",
  formatTime = defaultFormat,
  className,
}: CatalogUpdateNoticeProps): ReactElement | null {
  const { revision, updatedAt } = usePortolan();
  const [dismissed, setDismissed] = useState(0);
  const when = updatedAt === null ? null : formatTime(new Date(updatedAt));
  if (variant === "inline") {
    // Always rendered (empty at first) so screen readers announce the update when it appears.
    return (
      <span className={["rgl-update rgl-muted", className].filter(Boolean).join(" ")} role="status">
        {revision > 0 && when ? `Updated ${when}` : null}
      </span>
    );
  }
  if (revision === 0 || !when || dismissed === revision) return null;
  return (
    <Notice kind="info" title={message} onDismiss={() => setDismissed(revision)} className={className}>
      Updated at {when}. The map kept its view and layers.
    </Notice>
  );
}
