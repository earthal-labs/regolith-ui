import { Chip } from "../ui/Chip";
import { PanelBox } from "../layout/Panel";
import { ExternalLink } from "lucide-react";
import type { ElementType } from "react";
import type { StacLink } from "../catalog/types";
import { formatTime } from "../catalog/time";
import { FieldsTable } from "./FieldsTable";
import { useCollection } from "../context/PortolanContext";
import { resolveHref, safeHref } from "../catalog/url";
import { Thumbnail } from "../ui/Thumbnail";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

export interface CollectionInfoProps {
  /** The id of the catalog collection to use. */
  collectionId: string;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** Show the table of columns. Default true. */
  showColumns?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

interface Provider {
  name: string;
  url?: string;
  roles?: string[];
}

const LINK_LABELS: Record<string, MessageKey> = {
  describedby: "info.readme",
  via: "info.source",
  license: "info.licenceText",
  agents: "info.agents",
};

/** A collection's metadata as a readable page: description, licence, providers, extent, columns and links. */
export function CollectionInfo({ collectionId, headingLevel = 3, showColumns = true, className }: CollectionInfoProps) {
  const t = useT();
  const c = useCollection(collectionId);
  const Heading = `h${headingLevel}` as ElementType;
  const Sub = `h${Math.min(headingLevel + 1, 6)}` as ElementType;
  if (!c) return null;
  const providers = (Array.isArray(c.raw.providers) ? c.raw.providers : []) as Provider[];
  const links = ((Array.isArray(c.raw.links) ? c.raw.links : []) as StacLink[]).filter((l) => LINK_LABELS[l.rel]);
  const [start, end] = c.temporal ?? [null, null];

  return (
    <PanelBox as="article" className={["rgl-info", className].filter(Boolean).join(" ")}>
      <Thumbnail className="rgl-info__thumb" src={c.thumbnail} fallback={null} />
      <Heading className="rgl-info__title">{c.title}</Heading>
      {c.description ? <p>{c.description}</p> : null}
      {c.keywords.length ? (
        <ul className="rgl-info__keywords" aria-label={t("info.keywords")}>
          {c.keywords.map((k) => (
            <li key={k}>
              <Chip size="sm">{k}</Chip>
            </li>
          ))}
        </ul>
      ) : null}
      <dl className="rgl-info__facts">
        {c.license ? (
          <>
            <dt>{t("info.licence")}</dt>
            <dd>{c.license}</dd>
          </>
        ) : null}
        {providers.length ? (
          <>
            <dt>{t("info.providers")}</dt>
            <dd>
              <ul className="rgl-plain-list">
                {providers.map((p) => (
                  <li key={p.name}>
                    {safeHref(p.url) ? <a href={safeHref(p.url)}>{p.name}</a> : p.name}
                    {p.roles?.length ? <span className="rgl-muted"> ({p.roles.join(", ")})</span> : null}
                  </li>
                ))}
              </ul>
            </dd>
          </>
        ) : null}
        {start || end ? (
          <>
            <dt>{t("info.time")}</dt>
            <dd>{t("info.timeRange", { from: start ? formatTime(start) : t("info.open"), to: end ? formatTime(end) : t("info.present") })}</dd>
          </>
        ) : null}
        {c.bbox ? (
          <>
            <dt>{t("info.extent")}</dt>
            <dd>
              {c.bbox.map((n) => n.toFixed(2)).join(", ")} <span className="rgl-muted">{t("info.wsen")}</span>
            </dd>
          </>
        ) : null}
        {typeof c.raw["table:row_count"] === "number" ? (
          <>
            <dt>{t("info.rows")}</dt>
            <dd>{(c.raw["table:row_count"] as number).toLocaleString(t.locale)}</dd>
          </>
        ) : null}
      </dl>
      {showColumns && c.columns.length ? (
        <details className="rgl-info__columns">
          <summary>
            <Sub className="rgl-info__subtitle">{t("info.columns", { count: c.columns.length })}</Sub>
          </summary>
          <FieldsTable columns={c.columns} />
        </details>
      ) : null}
      <ul className="rgl-plain-list rgl-info__links">
        {links.map((l) => (
          <li key={l.href}>
            <a href={safeHref(resolveHref(l.href, c.url))}>
              {t(LINK_LABELS[l.rel]!)}
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </li>
        ))}
        <li>
          <a href={safeHref(c.url)}>
            {t("info.stac")}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </li>
      </ul>
    </PanelBox>
  );
}
