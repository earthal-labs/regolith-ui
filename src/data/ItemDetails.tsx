import { Database, ExternalLink, Files, Grid3x3, LineChart, Map as MapIcon, Shapes, Table2 } from "lucide-react";
import { datasetFacts, freshnessLabel } from "../catalog/discovery";
import type { ElementType, ReactNode } from "react";
import { downloadableAssets, formatBytes, formatLabel, isGeoParquet, renderPath } from "../catalog/render";
import type { StacLink } from "../catalog/types";
import { resolveHref, safeHref } from "../catalog/url";
import { DownloadPanel } from "../components/DownloadPanel";
import { FieldsTable } from "./FieldsTable";
import { useCollection } from "../context/PortolanContext";
import { Tabs } from "../layout/Tabs";
import { AttributeTable } from "./AttributeTable";
import { canAccess, useAuth } from "../auth/AuthContext";
import { AccessBadge } from "../auth/components";
import { DataUrls } from "./DataUrls";
import { Avatar } from "../ui/Avatar";
import { Chip } from "../ui/Chip";
import { Thumbnail } from "../ui/Thumbnail";

export interface ItemDetailsProps {
  collectionId: string;
  /** Heading level of the title. Use 1 when this is the page. Default 2. */
  headingLevel?: 1 | 2 | 3;
  /** Shows an "Open in map" button (only for collections that can be drawn). */
  onOpenInMap?: () => void;
  /** More buttons beside "Open in map" (share, edit, request access…). */
  actions?: ReactNode;
  /** Show the Data tab (the attribute table) for GeoParquet collections. Default true. */
  showData?: boolean;
  className?: string;
}

interface Provider {
  name: string;
  url?: string;
  roles?: string[];
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const KIND_ICONS = { Raster: Grid3x3, Vector: Shapes, Table: Table2, "Time series": LineChart, Files };

function formatYear(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: "numeric", month: "short" });
}

const LINK_LABELS: Record<string, string> = {
  describedby: "Documentation",
  via: "Original source",
  license: "Licence text",
};

/**
 * A page about one collection, like a portal's item page: a header with the thumbnail, title and actions;
 * tabs for the overview, fields, data and files; and a side column with the facts and the URLs to use it
 * in QGIS, ArcGIS Pro or code.
 */
export function ItemDetails({ collectionId, headingLevel = 2, onOpenInMap, actions, showData = true, className }: ItemDetailsProps) {
  const c = useCollection(collectionId);
  const auth = useAuth();
  if (!c) return null;
  const allowed = canAccess(c, auth?.user);
  const mappable = renderPath(c).kind !== "none";
  const Heading = `h${headingLevel}` as ElementType;
  const Sub = `h${headingLevel + 1}` as ElementType;
  const providers = (Array.isArray(c.raw.providers) ? c.raw.providers : []) as Provider[];
  const links = ((Array.isArray(c.raw.links) ? c.raw.links : []) as StacLink[]).filter((l) => LINK_LABELS[l.rel]);
  const files = downloadableAssets(c);
  const formats = [...new Set(files.map((a) => formatLabel(a, c)))];
  const totalSize = files.reduce((n, a) => n + (a.size ?? 0), 0);
  const rows = typeof c.raw["table:row_count"] === "number" ? (c.raw["table:row_count"] as number) : undefined;
  const [start, end] = c.temporal ?? [null, null];
  const producer = providers.find((p) => p.roles?.includes("producer") || p.roles?.includes("licensor")) ?? providers[0];
  const info = datasetFacts(c);
  const KindIcon = KIND_ICONS[info.kind as keyof typeof KIND_ICONS] ?? Database;
  const freshness = freshnessLabel(info);
  const facts: [string, string][] = [
    ...(producer ? [["Source", producer.name] as [string, string]] : []),
    ...(info.created ? [["Published", formatDate(info.created)] as [string, string]] : []),
    ...(info.updated ? [["Updated", formatDate(info.updated)] as [string, string]] : []),
    ...(start || end ? [["Covers", `${start ? formatYear(start) : "Open"} to ${end ? formatYear(end) : "now"}`] as [string, string]] : []),
    ["Format", formats.join(", ") || "None"],
    ...(totalSize ? [["Size", formatBytes(totalSize)!] as [string, string]] : []),
    ...(rows !== undefined ? [["Records", rows.toLocaleString()] as [string, string]] : []),
    ...(c.license ? [["Licence", c.license] as [string, string]] : []),
  ];
  const hasTable = allowed && showData && c.assets.some((a) => a.roles.includes("data") && isGeoParquet(a));

  const tabs = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <div className="rgl-item__prose">
          {c.description ? <p>{c.description}</p> : <p className="rgl-muted">No description.</p>}
          {links.length ? (
            <ul className="rgl-plain-list rgl-item__links">
              {links.map((l) => (
                <li key={l.href}>
                  <a href={safeHref(resolveHref(l.href, c.url))}>
                    {LINK_LABELS[l.rel]}
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ),
    },
    ...(c.columns.length
      ? [
          {
            id: "fields",
            label: `Fields (${c.columns.length})`,
            content: (
              <div className="rgl-attrtable__scroll" tabIndex={0} role="region" aria-label="Fields">
                <FieldsTable columns={c.columns} />
              </div>
            ),
          },
        ]
      : []),
    ...(hasTable ? [{ id: "data", label: "Data", content: <AttributeTable collectionId={c.id} pageSize={15} /> }] : []),
    ...(allowed
      ? [{ id: "files", label: "Files", content: <DownloadPanel collectionIds={[c.id]} inView={false} headingLevel={(headingLevel + 1) as 2} /> }]
      : []),
  ];

  return (
    <article className={["rgl-item", className].filter(Boolean).join(" ")}>
      <header className="rgl-item__header">
        <div className="rgl-item__head">
          <p className="rgl-item__kind">
            <span className="rgl-item__kindpill">
              <KindIcon size={14} aria-hidden="true" />
              <span className="rgl-trim">{info.kind}</span>
            </span>
            {info.group ? <span className="rgl-trim">{info.group}</span> : null}
            <AccessBadge collection={c} />
          </p>
          <Heading className="rgl-item__title">{c.title}</Heading>
          {info.publisher || freshness ? (
            <p className="rgl-item__byline">
              {info.publisher ? (
                <>
                  <Avatar name={info.publisher.name} src={info.publisher.image} size="sm" decorative />
                  <span className="rgl-trim rgl-item__publisher">{info.publisher.name}</span>
                </>
              ) : null}
              {info.publisher && freshness ? (
                <span className="rgl-item__dot" aria-hidden="true">
                  ·
                </span>
              ) : null}
              {freshness ? <span className="rgl-trim">{freshness}</span> : null}
            </p>
          ) : null}
          {!allowed || (onOpenInMap && allowed && mappable) || actions ? (
            <div className="rgl-item__actions">
              {!allowed ? (
                <>
                  {auth && !auth.user ? (
                    <button type="button" className="rgl-button rgl-button--primary" onClick={auth.signIn}>
                      Sign in to use this data
                    </button>
                  ) : (
                    <p className="rgl-item__locked">{auth?.user ? "Your account doesn't have access to this data." : "This data needs sign-in."}</p>
                  )}
                </>
              ) : null}
              {onOpenInMap && allowed && mappable ? (
                <button type="button" className="rgl-button rgl-button--primary" onClick={onOpenInMap}>
                  <MapIcon size={16} aria-hidden="true" /> Open in map
                </button>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
        <Thumbnail className="rgl-item__thumb" src={c.thumbnail} fallback={null} />
      </header>
      <div className="rgl-item__body">
        <div className="rgl-item__main">
          <Tabs label="Item" tabs={tabs} />
        </div>
        <aside className="rgl-item__side" aria-label="About this item">
          <section className="rgl-item__card">
            <Sub className="rgl-item__subtitle">Details</Sub>
            <dl className="rgl-item__facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          {c.keywords.length ? (
            <section className="rgl-item__card">
              <Sub className="rgl-item__subtitle">Tags</Sub>
              <ul className="rgl-item__tags">
                {c.keywords.map((k) => (
                  <li key={k}>
                    <Chip size="sm">{k}</Chip>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {allowed ? (
            <div className="rgl-item__card">
              <DataUrls collectionId={c.id} headingLevel={(headingLevel + 1) as 2} />
            </div>
          ) : null}
        </aside>
      </div>
    </article>
  );
}
