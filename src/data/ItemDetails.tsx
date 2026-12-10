import {
  CalendarRange,
  Database,
  ExternalLink,
  FileType,
  Files,
  Grid3x3,
  HardDrive,
  LineChart,
  Map as MapIcon,
  Rows3,
  Scale,
  Shapes,
  Table2,
} from "lucide-react";
import { datasetFacts, freshnessLabel } from "../catalog/discovery";
import type { ElementType, ReactElement, ReactNode } from "react";
import { Skeleton } from "../ui/Skeleton";
import { HeroBackdrop } from "../discovery/HeroParts";
import { Expandable } from "../ui/Expandable";
import { downloadableAssets, formatBytes, formatLabel, isGeoParquet, renderPath } from "../catalog/render";
import type { StacLink } from "../catalog/types";
import { resolveHref, safeHref } from "../catalog/url";
import { DownloadPanel } from "../components/DownloadPanel";
import { FieldsTable } from "./FieldsTable";
import { useCollection } from "../context/PortolanContext";
import { Tabs } from "../layout/Tabs";
import { AttributeTable } from "./AttributeTable";
import { AccessBadge } from "../auth/components";
import { DataUrls } from "./DataUrls";
import { Avatar } from "../ui/Avatar";
import { Chip } from "../ui/Chip";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";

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

/** Web addresses in a description become links (through safeHref); everything else stays text. */
function linkified(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /https?:\/\/[^\s<>"]+/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    // A sentence's full stop or a closing bracket after an address isn't part of it.
    const url = m[0].replace(/[.,;:!?)\]]+$/, "");
    const at = m.index ?? 0;
    out.push(text.slice(last, at));
    out.push(
      <a key={at} href={safeHref(url)} className="rgl-item__inlinelink">
        {url.replace(/^https?:\/\//, "")}
      </a>,
    );
    last = at + url.length;
  }
  out.push(text.slice(last));
  return out;
}

const LINK_LABELS: Record<string, string> = {
  describedby: "Documentation",
  via: "Original source",
  license: "Licence text",
};

/**
 * A page about one collection, like a portal's item page: a header with the thumbnail, title and actions;
 * tabs for the overview, fields, data and files; and a side column with the facts and the URLs to use it
 * in desktop GIS or code.
 */
export function ItemDetails({ collectionId, headingLevel = 2, onOpenInMap, actions, showData = true, className }: ItemDetailsProps) {
  const c = useCollection(collectionId);
  // Collections the user can't open never reach here: the provider leaves them out, so this is null for them.
  if (!c) return null;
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
  // The few facts people look for first, as tiles under the header; the rest go in the Details card.
  const glance: { icon: ElementType; label: string; value: string }[] = [
    ...(start || end ? [{ icon: CalendarRange, label: "Covers", value: `${start ? formatYear(start) : "Open"} to ${end ? formatYear(end) : "now"}` }] : []),
    { icon: FileType, label: "Format", value: formats.join(", ") || "None" },
    ...(totalSize ? [{ icon: HardDrive, label: "Size", value: formatBytes(totalSize)! }] : []),
    ...(rows !== undefined ? [{ icon: Rows3, label: "Records", value: rows.toLocaleString() }] : []),
    ...(c.license ? [{ icon: Scale, label: "Licence", value: c.license }] : []),
  ].slice(0, 4);
  const shown = new Set(glance.map((g) => g.label));
  const facts: [string, string][] = [
    ...(producer ? [["Source", producer.name] as [string, string]] : []),
    ...(info.created ? [["Published", formatDate(info.created)] as [string, string]] : []),
    ...(info.updated ? [["Updated", formatDate(info.updated)] as [string, string]] : []),
    ...(files.length ? [["Files", files.length.toLocaleString()] as [string, string]] : []),
    ...(rows !== undefined && !shown.has("Records") ? [["Records", rows.toLocaleString()] as [string, string]] : []),
    ...(c.license && !shown.has("Licence") ? [["Licence", c.license] as [string, string]] : []),
  ];
  const hasTable = showData && c.assets.some((a) => a.roles.includes("data") && isGeoParquet(a));

  const tabs = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <Expandable className="rgl-item__prose" height="11rem" fill>
          {c.description ? (
            c.description
              .split(/\n\s*\n/)
              .filter((para) => para.trim())
              .map((para, i) => <p key={i}>{linkified(para.trim())}</p>)
          ) : (
            <p className="rgl-muted">No description.</p>
          )}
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
        </Expandable>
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
    { id: "files", label: "Files", content: <DownloadPanel collectionIds={[c.id]} inView={false} headingLevel={(headingLevel + 1) as 2} /> },
  ];

  return (
    <article className={["rgl-item", className].filter(Boolean).join(" ")}>
      <header className="rgl-item__header rgl-hero">
        <HeroBackdrop />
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
          {(onOpenInMap && mappable) || actions ? (
            <div className="rgl-item__actions">
              {onOpenInMap && mappable ? (
                <button type="button" className="rgl-button rgl-button--primary" onClick={onOpenInMap}>
                  <MapIcon size={16} aria-hidden="true" /> Open in map
                </button>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
        <CollectionThumbnail className="rgl-item__thumb" collection={c} loading="eager" />
      </header>
      <dl className="rgl-item__glance">
        {glance.map(({ icon: Icon, label, value }) => (
          <div key={label}>
            <dt>
              <span className="rgl-item__glanceicon" aria-hidden="true">
                <Icon size={16} />
              </span>
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="rgl-item__body">
        <div className="rgl-item__main">
          <Tabs label="Item" tabs={tabs} />
        </div>
        <aside className="rgl-item__side" aria-label="About this item">
          {facts.length ? (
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
          ) : null}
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
          <div className="rgl-item__card">
            <DataUrls collectionId={c.id} headingLevel={(headingLevel + 1) as 2} />
          </div>
        </aside>
      </div>
    </article>
  );
}

/**
 * An item page while its catalog loads: the dark band, the side cards and the tabs as placeholders in their own shape,
 * so the page lands without a jump and never shows a blank screen.
 */
export function ItemSkeleton({ label = "Loading the item", className }: { label?: string; className?: string }): ReactElement {
  return (
    <div className={["rgl-item rgl-item--skeleton", className].filter(Boolean).join(" ")} role="status">
      <span className="rgl-visually-hidden">{label}&hellip;</span>
      <div className="rgl-item__header rgl-hero" aria-hidden="true">
        <HeroBackdrop />
        <div className="rgl-item__head">
          <span className="rgl-hero__text rgl-hero__pending" style={{ inlineSize: "6rem", blockSize: "1.5rem" }} />
          <span className="rgl-hero__title rgl-hero__pending" style={{ inlineSize: "min(26rem, 80%)" }} />
          <span className="rgl-hero__text rgl-hero__pending" style={{ inlineSize: "12rem", blockSize: "1.25rem" }} />
        </div>
        <span className="rgl-item__thumb rgl-hero__pending" style={{ aspectRatio: "16 / 9" }} />
      </div>
      <div className="rgl-item__body" aria-hidden="true">
        <div className="rgl-item__main">
          <Skeleton width="14rem" height="1.25rem" />
          <Skeleton lines={5} />
        </div>
        <aside className="rgl-item__side">
          <div className="rgl-item__card">
            <Skeleton lines={4} />
          </div>
        </aside>
      </div>
    </div>
  );
}
