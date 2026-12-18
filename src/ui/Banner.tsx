import { AlertTriangle, Info, OctagonAlert, X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { safeHref } from "../catalog/url";
import { CapIcon } from "./CapIcon";
import { IconButton } from "./Button";
import { useT } from "../i18n/I18n";

export interface BannerProps {
  /** "info" (default), "warning" or "critical": the colour and the icon. */
  tone?: "info" | "warning" | "critical";
  /** The message: plain text or a short line with a link. */
  children: ReactNode;
  /** A link after the message. The address goes through safeHref. */
  link?: { label: string; href: string };
  /** Shows a close button. */
  onDismiss?: () => void;
  /** Names the region for screen readers. Default "Announcement". */
  label?: string;
  /** Run the text the full width of the window (a full-screen map) instead of the site's content column (`--rgl-page-width`, 80rem by default). */
  fluid?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const ICONS = { info: Info, warning: AlertTriangle, critical: OctagonAlert };
const SPOKEN = { info: "banner.info", warning: "banner.warning", critical: "banner.critical" } as const;

/**
 * A full-width strip of news for everyone on the page: planned maintenance, an outage, a new dataset. A tinted band with
 * an icon, the words, an optional link and close button, centred in the same column as the site bar. It is a named
 * region, not a live one: it is there when the page opens, so it is read in order rather than interrupting.
 */
export function Banner({ tone = "info", children, link, onDismiss, label: labelGiven, fluid = false, className }: BannerProps): ReactElement {
  const t = useT();
  const label = labelGiven ?? t("banner.label");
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
          <span className="rgl-visually-hidden">{t(SPOKEN[tone])}: </span>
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
          <IconButton label={t("banner.dismiss")} icon={<X size={16} aria-hidden="true" />} className="rgl-banner__close" onClick={onDismiss} />
        ) : null}
      </div>
    </div>
  );
}
