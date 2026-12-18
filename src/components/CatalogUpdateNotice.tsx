import { useState, type ReactElement, type ReactNode } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { useI18n } from "../i18n/I18n";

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

/** Tells people, quietly, that a catalog refresh brought newer data. Shows nothing until one has. */
export function CatalogUpdateNotice({ variant = "notice", message: messageGiven, formatTime, className }: CatalogUpdateNoticeProps): ReactElement | null {
  const { revision, updatedAt } = usePortolan();
  const { t, locale } = useI18n();
  const message = messageGiven ?? t("update.title");
  const [dismissed, setDismissed] = useState(0);
  const when =
    updatedAt === null ? null : (formatTime ?? ((d: Date) => d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })))(new Date(updatedAt));
  if (variant === "inline") {
    // Always rendered (empty at first) so screen readers announce the update when it appears.
    return (
      <span className={["rgl-update rgl-muted", className].filter(Boolean).join(" ")} role="status">
        {revision > 0 && when ? t("update.inline", { when }) : null}
      </span>
    );
  }
  if (revision === 0 || !when || dismissed === revision) return null;
  return (
    <Notice kind="info" title={message} onDismiss={() => setDismissed(revision)} className={className}>
      {t("update.text", { when })}
    </Notice>
  );
}
