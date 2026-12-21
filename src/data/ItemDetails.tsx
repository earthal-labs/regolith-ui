import { Database, Files, Grid3x3, Info, LineChart, Map as MapIcon, Shapes, Table2 } from "lucide-react";
import { datasetFacts, freshnessLabel, kindLabel } from "../catalog/discovery";
import { english, type Translate } from "../i18n/core";
import type { MessageKey } from "../i18n/messages";
import type { ElementType, ReactElement, ReactNode } from "react";
import { Skeleton } from "../ui/Skeleton";
import { HeroBackdrop } from "../discovery/HeroParts";
import { Expandable } from "../ui/Expandable";
import { firstSentence, ItemFacts, ItemOverview, ItemTags, ItemTerms, itemSideColumn, textField } from "./itemSections";
import { downloadableAssets, formatBytes, formatLabel, isGeoParquet, renderPath, unlistedRaster } from "../catalog/render";
import type { StacLink } from "../catalog/types";
import { resolveHref } from "../catalog/url";
import { DownloadPanel } from "../components/DownloadPanel";
import { FieldsTable } from "./FieldsTable";
import { useCollection } from "../context/PortolanContext";
import { Loader } from "../layout/feedback";
import { Tabs } from "../layout/Tabs";
import { useItemByline } from "../discovery/itemOwners";
import { AttributeTable } from "./AttributeTable";
import { AccessBadge } from "../auth/components";
import { DataUrls } from "./DataUrls";
import { Avatar } from "../ui/Avatar";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { ItemHistory, useItemVersions } from "./ItemHistory";
import { useReadme } from "./readme";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";
import { useProjectionMissing } from "../components/useProjectionMissing";

export interface ItemDetailsProps {
  /** The id of the catalog collection to use. */
  collectionId: string;
  /** Heading level of the title. Use 1 when this is the page. Default 2. */
  headingLevel?: 1 | 2 | 3;
  /**
   * Shows a "View" button that opens it in the map (only for collections that can be drawn). A raster the map can't
   * draw for its projection says so in the button's place.
   */
  onOpenInMap?: () => void;
  /** More buttons beside "View" (share, edit, request access…). */
  actions?: ReactNode;
  /** The item's owner as people know them (a portal's sharing owner). Without it, the catalog's publisher. */
  owner?: string;
  /** Show the Data tab (the attribute table) for GeoParquet collections. Default true. */
  showData?: boolean;
  /** Restores one of the dataset's versions (History tab). Without it, History only lists them. */
  onRestoreVersion?: (version: string) => Promise<void>;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

interface Provider {
  name: string;
  url?: string;
  roles?: string[];
}

function formatDate(iso: string, locale?: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}

const KIND_ICONS = { Raster: Grid3x3, Vector: Shapes, Table: Table2, "Time series": LineChart, Files };

function formatYear(iso: string, locale?: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(locale, { year: "numeric", month: "short" });
}

const DAY_MS = 86_400_000;

/**
 * The "Covers" row: a short span to the day ("Dec 8 – 15, 2026"), a longer one by month ("Jan 2020 – Dec 2025"),
 * one date once. Dates are read in UTC, as catalogs write them, so a midnight-UTC day doesn't slip back a day.
 */
export function formatCoverage(start: string | null, end: string | null, t: Translate = english): string | undefined {
  if (!start && !end) return undefined;
  const a = start ? new Date(start) : null;
  const b = end ? new Date(end) : null;
  if (!a || !b || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    return t("info.timeRange", { from: start ? formatYear(start, t.locale) : t("info.open"), to: end ? formatYear(end, t.locale) : t("info.now") });
  }
  const short = Math.abs(b.getTime() - a.getTime()) <= 92 * DAY_MS;
  const fmt = new Intl.DateTimeFormat(
    t.locale,
    short ? { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" } : { year: "numeric", month: "short", timeZone: "UTC" },
  );
  return a <= b ? fmt.formatRange(a, b) : fmt.formatRange(b, a);
}

const LINK_LABELS: Record<string, MessageKey> = {
  describedby: "item.documentation",
  via: "info.source",
  license: "info.licenceText",
};

/**
 * A page about one collection, like a portal's item page: a header with the thumbnail, title and actions;
 * tabs for the overview, fields, data and files; and a side column with the facts and the URLs to use it
 * in desktop GIS or code.
 */
export function ItemDetails({ collectionId, headingLevel = 2, onOpenInMap, actions, owner, showData = true, onRestoreVersion, className }: ItemDetailsProps) {
  const t = useT();
  const c = useCollection(collectionId);
  const history = useItemVersions(c);
  const readme = useReadme(c);
  // The owner as a member of the site knows them, before the catalog's publisher.
  const byline = useItemByline(c?.id);
  const path = c ? renderPath(c) : null;
  // A raster with no projection in the catalog is drawn as Web Mercator, unless its own header says otherwise. Only a
  // page that offers the map needs to know.
  const projectionMissing = useProjectionMissing(onOpenInMap ? unlistedRaster(path) : undefined);
  // Collections the user can't open never reach here: the provider leaves them out, so this is null for them.
  if (!c || !path) return null;
  const mappable = path.kind !== "none" && !projectionMissing;
  // Why a raster has no View: its projection, when that is what keeps it off the map.
  const noMap = projectionMissing
    ? t("render.projectionMissing")
    : path.kind === "none" && path.code === "render.projection"
      ? t(path.code, path.values)
      : undefined;
  const Heading = `h${headingLevel}` as ElementType;
  const providers = (Array.isArray(c.raw.providers) ? c.raw.providers : []) as Provider[];
  const links = ((Array.isArray(c.raw.links) ? c.raw.links : []) as StacLink[]).filter((l) => LINK_LABELS[l.rel]);
  const files = downloadableAssets(c);
  const formats = [...new Set(files.map((a) => formatLabel(a, c)))];
  const totalSize = files.reduce((n, a) => n + (a.size ?? 0), 0);
  const [start, end] = c.temporal ?? [null, null];
  const producer = providers.find((p) => p.roles?.includes("producer") || p.roles?.includes("licensor")) ?? providers[0];
  const info = datasetFacts(c, t);
  const KindIcon = KIND_ICONS[info.kind as keyof typeof KIND_ICONS] ?? Database;
  const freshness = freshnessLabel(info, undefined, t);
  const who = byline ?? info.publisher;
  const licenceLink = ((Array.isArray(c.raw.links) ? c.raw.links : []) as StacLink[]).find((l) => l.rel === "license");
  // The same rows on every item page, in the same order (see itemSections).
  const facts: [string, string | undefined][] = [
    [t("item.type"), kindLabel(info.kind, t)],
    [t("item.owner"), owner ?? byline?.name ?? info.publisher?.name ?? producer?.name],
    [t("item.published"), info.created ? formatDate(info.created, t.locale) : undefined],
    [t("item.updated"), info.updated ? formatDate(info.updated, t.locale) : undefined],
    [t("item.covers"), formatCoverage(start, end, t)],
    [t("item.format"), formats.join(", ") || undefined],
    [t("item.size"), totalSize ? formatBytes(totalSize) : undefined],
    [t("info.licence"), c.license],
  ];
  const hasTable = showData && c.assets.some((a) => a.roles.includes("data") && isGeoParquet(a));

  const tabs = [
    {
      id: "overview",
      label: t("item.overview"),
      content: (
        <Expandable className="rgl-item__prose" height="11rem" fill fillTo={itemSideColumn}>
          {readme.loading ? (
            // The README replaces the description: wait for it in the same box, so the text never swaps under the reader.
            <Loader lines={6} />
          ) : (
            <ItemOverview
              language={c.language}
              headingLevel={(headingLevel + 1) as 2 | 3 | 4}
              summary={textField(c.raw, "regolith:summary", 300) ?? firstSentence(c.description)}
              description={readme.text ?? c.description}
              acknowledgements={textField(c.raw, "regolith:acknowledgements")}
              providers={providers.filter((p) => typeof p?.name === "string").map((p) => ({ name: p.name, url: p.url }))}
              links={links.filter((l) => l.rel !== "license").map((l) => ({ label: t(LINK_LABELS[l.rel]!), href: resolveHref(l.href, c.url) }))}
            />
          )}
        </Expandable>
      ),
    },
    ...(c.columns.length
      ? [
          {
            id: "fields",
            label: t("item.fields"),
            content: (
              <div className="rgl-attrtable__scroll" tabIndex={0} role="region" aria-label={t("item.fields")}>
                <FieldsTable columns={c.columns} />
              </div>
            ),
          },
        ]
      : []),
    ...(hasTable ? [{ id: "data", label: t("item.data"), content: <AttributeTable collectionId={c.id} pageSize={15} /> }] : []),
    { id: "files", label: t("item.files"), content: <DownloadPanel collectionIds={[c.id]} inView={false} headingLevel={(headingLevel + 1) as 2} /> },
    // History: the versions Portolan keeps (versions.json), once there are some.
    ...(history.versions?.length
      ? [
          {
            id: "history",
            label: t("item.history"),
            content: (
              <ItemHistory
                versions={history.versions}
                loading={history.loading}
                onRestore={onRestoreVersion}
                title={c.title}
                headingLevel={(headingLevel + 1) as 2 | 3 | 4}
              />
            ),
          },
        ]
      : []),
    {
      id: "terms",
      label: t("item.terms"),
      content: (
        <ItemTerms
          headingLevel={(headingLevel + 1) as 2 | 3 | 4}
          licence={c.license}
          licenceHref={licenceLink ? resolveHref(licenceLink.href, c.url) : undefined}
          terms={textField(c.raw, "regolith:terms")}
        />
      ),
    },
  ];

  return (
    <article className={["rgl-item", className].filter(Boolean).join(" ")}>
      <header className="rgl-item__header rgl-hero">
        <HeroBackdrop />
        <div className="rgl-item__head">
          <p className="rgl-item__kind">
            <span className="rgl-item__kindpill">
              <KindIcon size={14} aria-hidden="true" />
              <span className="rgl-trim">{kindLabel(info.kind, t)}</span>
            </span>
            <AccessBadge collection={c} />
          </p>
          <Heading className="rgl-item__title" lang={c.language?.code} dir={c.language?.dir}>
            {c.title}
          </Heading>
          {who || freshness ? (
            <p className="rgl-item__byline">
              {who ? (
                <>
                  <Avatar name={who.name} src={who.image} size="sm" decorative />
                  <span className="rgl-trim rgl-item__publisher">{who.name}</span>
                </>
              ) : null}
              {who && freshness ? (
                <span className="rgl-item__dot" aria-hidden="true">
                  ·
                </span>
              ) : null}
              {freshness ? <span className="rgl-trim">{freshness}</span> : null}
            </p>
          ) : null}
          {onOpenInMap && noMap ? (
            <p className="rgl-item__nomap">
              <Info size={16} aria-hidden="true" />
              <span>{noMap}</span>
            </p>
          ) : null}
          {(onOpenInMap && mappable) || actions ? (
            <div className="rgl-item__actions">
              {onOpenInMap && mappable ? (
                <Button variant="primary" onClick={onOpenInMap} icon={<MapIcon size={16} aria-hidden="true" />}>
                  {t("item.view")}
                </Button>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
        <CollectionThumbnail className="rgl-item__thumb" collection={c} loading="eager" />
      </header>
      <div className="rgl-item__body">
        <div className="rgl-item__main">
          <Tabs label={t("item.label")} tabs={tabs} />
        </div>
        <aside className="rgl-item__side" aria-label={t("item.about")}>
          <ItemFacts rows={facts} headingLevel={(headingLevel + 1) as 2 | 3 | 4} />
          <ItemTags tags={c.keywords} headingLevel={(headingLevel + 1) as 2 | 3 | 4} />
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
export function ItemSkeleton({ label: labelGiven, className }: { label?: string; className?: string }): ReactElement {
  const t = useT();
  const label = labelGiven ?? t("item.loading");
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
