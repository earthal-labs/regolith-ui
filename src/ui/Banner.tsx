import { AlertTriangle, Info, OctagonAlert, X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { safeHref } from "../catalog/url";
import { CapIcon } from "./CapIcon";

export interface BannerProps {
  /** "info" (default), "warning" or "critical": the colour and the icon. */
  tone?: "info" | "warning" | "critical";
  children: ReactNode;
  /** A link after the message. The address goes through safeHref. */
  link?: { label: string; href: string };
  /** Shows a close button. */
  onDismiss?: () => void;
  /** Names the region for screen readers. Default "Announcement". */
  label?: string;
  /** Run the text the full width of the window (a full-screen map) instead of the site's 80rem column. */
  fluid?: boolean;
  className?: string;
}

const ICONS = { info: Info, warning: AlertTriangle, critical: OctagonAlert };
const SPOKEN = { info: "Notice", warning: "Warning", critical: "Important" };

/**
 * A full-width strip of news for everyone on the page: planned maintenance, an outage, a new dataset. A tinted band with
 * an icon, the words, an optional link and close button, centred in the same column as the site bar. It is a named
 * region, not a live one: it is there when the page opens, so it is read in order rather than interrupting.
 */
export function Banner({ tone = "info", children, link, onDismiss, label = "Announcement", fluid = false, className }: BannerProps): ReactElement {
  const Icon = ICONS[tone];
  return (
    <div
      role="region"
      aria-label={label}
      className={["rgl-banner", `rgl-banner--${tone}`, fluid ? "rgl-banner--fluid" : "", className].filter(Boolean).join(" ")}
    >
      <div className="rgl-banner__inner">
        <CapIcon className="rgl-banner__icon">
          <Icon size={18} aria-hidden="true" />
        </CapIcon>
        <p className="rgl-banner__text">
          <span className="rgl-visually-hidden">{SPOKEN[tone]}: </span>
          {children}
          {link ? (
            <>
              {" "}
              <a className="rgl-banner__link" href={safeHref(link.href)}>
                {link.label}
              </a>
            </>
          ) : null}
        </p>
        {onDismiss ? (
          <button type="button" className="rgl-icon-button rgl-banner__close" aria-label="Dismiss announcement" onClick={onDismiss}>
            <X size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
