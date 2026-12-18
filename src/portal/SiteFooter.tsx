import type { ReactElement } from "react";
import { safeHref } from "../catalog/url";
import { useSiteFeatured } from "./brand";
import { useT } from "../i18n/I18n";

/**
 * The foot of a portal page: the links an administrator lists on Organization > Site (terms, privacy, accessibility),
 * after the organization's name. Nothing when there are none.
 */
export function SiteFooter({ className }: { className?: string }): ReactElement | null {
  const t = useT();
  const featured = useSiteFeatured();
  const links = featured?.footer ?? [];
  if (!links.length) return null;
  const name = featured?.profile?.name;
  return (
    <footer className={["rgl-sitefooter", className].filter(Boolean).join(" ")}>
      <div className="rgl-sitefooter__inner">
        {name ? <span className="rgl-sitefooter__name">{name}</span> : null}
        <nav aria-label={t("site.siteLinks")}>
          <ul className="rgl-sitefooter__links">
            {links.map((l) => (
              <li key={`${l.label}-${l.href}`}>
                <a href={safeHref(l.href)}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
