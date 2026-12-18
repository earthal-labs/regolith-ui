import { Layers, Map as MapIcon, MoreHorizontal } from "lucide-react";
import { useState, type ElementType, type ReactElement, type ReactNode } from "react";
import { AccessBadge } from "../auth/components";
import { datasetFacts, freshnessLabel } from "../catalog/discovery";
import { safeHref } from "../catalog/url";
import { webMapOf } from "../catalog/webmap";
import { useCollection, usePortolan } from "../context/PortolanContext";
import { HeroBackdrop } from "../discovery/HeroParts";
import { Avatar } from "../ui/Avatar";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { CopyList, CopyRow } from "../data/DataUrls";
import { Expandable } from "../ui/Expandable";
import { firstSentence, ItemFacts, ItemOverview, ItemTags, ItemTerms, itemSideColumn, textField } from "../data/itemSections";
import { Tabs } from "../layout/Tabs";
import { useItemByline } from "../discovery/itemOwners";
import { formatCoverage } from "../data/ItemDetails";
import { Thumbnail } from "../ui/Thumbnail";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { Button, ButtonLink } from "../ui/Button";
import { useT } from "../i18n/I18n";

export interface WebMapItemProps {
  /** The web map's id (as listed in the catalog's collections). */
  mapId: string;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 1 | 2 | 3;
  /** Where "View" goes, e.g. `./?webmap=<id>`. */
  openHref?: string;
  /** Or handle "View" in the app. */
  onOpen?: () => void;
  /** Open a layer's dataset page. Without it, layers are listed as text. */
  onOpenLayer?: (collectionId: string) => void;
  /** Called after the map was deleted (Delete shows for people who may edit it, when the app saves maps). */
  onDeleted?: () => void;
  /** More buttons beside Open (Share…). */
  actions?: ReactNode;
  /** Entries for the More actions menu (Edit details, Change owner…). Delete joins them when the map may be deleted. */
  more?: MenuItem[];
  /** The map's owner as people know them (a portal's sharing owner). Without it, whoever saved the map or the catalog's publisher. */
  owner?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

function formatDate(iso: string, locale?: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}

/** A web map's item page: what it shows, who made it, its layers, and a button to open it in the map viewer. */
export function WebMapItem({
  mapId,
  headingLevel = 2,
  openHref,
  onOpen,
  onOpenLayer,
  onDeleted,
  actions,
  more = [],
  owner: portalOwner,
  className,
}: WebMapItemProps): ReactElement | null {
  const t = useT();
  const c = useCollection(mapId);
  const { getCollection, webMaps, reloadWebMaps } = usePortolan();
  const [deleting, setDeleting] = useState(false);
  // The owner as a member of the site knows them, before the catalog's publisher.
  const byline = useItemByline(c?.id);
  const record = webMapOf(c);
  if (!c || !record) return null;
  const { map } = record;
  const Heading = `h${headingLevel}` as ElementType;
  const info = datasetFacts(c);
  const freshness = freshnessLabel(info, undefined, t);
  const who = byline ?? info.publisher;
  const canDelete = !!webMaps && record.source === "saved" && !!record.canEdit;
  const topFirst = [...map.layers].reverse();
  // Plain facts in the side card, as on any item page: what it is, what's in it, who made it and when.
  const owner = portalOwner ?? byline?.name ?? record.owner?.name ?? info.publisher?.name;
  const menu: MenuItem[] = [...more, ...(canDelete ? [{ label: t("ui.delete"), onSelect: () => setDeleting(true) }] : [])];
  // A map published in the catalog has only a summary: it is the description too, as on a dataset.
  const description = map.description ?? map.summary;
  // The same rows as a dataset's Details, with Layers in place of format and size.
  const facts: [string, string | undefined][] = [
    [t("item.type"), t("kind.map")],
    [t("item.owner"), owner],
    [t("item.published"), info.created ? formatDate(info.created, t.locale) : undefined],
    [t("item.updated"), info.updated ? formatDate(info.updated, t.locale) : undefined],
    [t("item.covers"), c.temporal ? formatCoverage(c.temporal[0], c.temporal[1]) : undefined],
    [t("layers.label"), map.layers.length.toLocaleString(t.locale)],
    [t("info.licence"), c.license],
  ];
  // Where the map opens, as a full address people can copy and send, like a dataset's data URLs.
  const link = openHref && typeof document !== "undefined" ? new URL(openHref, document.baseURI).href : undefined;

  const layerList = (
    <ul className="rgl-plain-list rgl-mapitem__layers">
      {topFirst.map((l) => {
        const dataset = getCollection(l.collection);
        const name = l.title ?? dataset?.title ?? l.collection;
        return (
          <li key={l.collection} className="rgl-mapitem__layer">
            <Thumbnail
              className="rgl-mapitem__layerthumb"
              src={dataset?.thumbnail}
              fallback={
                <span className="rgl-mapitem__layerthumb" aria-hidden="true">
                  <Layers size={16} />
                </span>
              }
            />
            <span className="rgl-mapitem__layertext">
              {dataset && onOpenLayer ? (
                <Button variant="link" onClick={() => onOpenLayer(l.collection)}>
                  {name}
                </Button>
              ) : (
                <span>{name}</span>
              )}
              {!dataset ? (
                <span className="rgl-muted"> {t("webmap.layerGone")}</span>
              ) : l.visible === false ? (
                <span className="rgl-muted"> {t("webmap.layerOff")}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
  // The same tabs as a dataset's page: Overview first, then what the map is made of.
  const tabs = [
    {
      id: "overview",
      label: t("item.overview"),
      content: (
        <Expandable className="rgl-item__prose" height="11rem" fill fillTo={itemSideColumn}>
          <ItemOverview
            headingLevel={(headingLevel + 1) as 2 | 3 | 4}
            summary={map.summary ?? firstSentence(map.description)}
            description={description}
            acknowledgements={textField(c.raw, "regolith:acknowledgements")}
          />
        </Expandable>
      ),
    },
    {
      id: "layers",
      label: t("layers.label"),
      content: map.layers.length ? layerList : <p className="rgl-muted">{t("webmap.thisMapHasNo")}</p>,
    },
    {
      id: "terms",
      label: t("item.terms"),
      content: <ItemTerms headingLevel={(headingLevel + 1) as 2 | 3 | 4} licence={c.license} terms={textField(c.raw, "regolith:terms")} />,
    },
  ];
  return (
    <article className={["rgl-item rgl-mapitem", className].filter(Boolean).join(" ")}>
      <header className="rgl-item__header rgl-hero">
        <HeroBackdrop />
        <div className="rgl-item__head">
          <p className="rgl-item__kind">
            <span className="rgl-item__kindpill">
              <MapIcon size={14} aria-hidden="true" />
              <span className="rgl-trim">{t("webmap.webMap")}</span>
            </span>
            <AccessBadge collection={c} />
          </p>
          <Heading className="rgl-item__title">{map.title}</Heading>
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
          <div className="rgl-item__actions">
            {openHref ? (
              <ButtonLink
                variant="primary"
                href={safeHref(openHref)}
                onClick={onOpen ? (e) => (e.preventDefault(), onOpen()) : undefined}
                icon={<MapIcon size={16} aria-hidden="true" />}
              >
                {t("item.view")}
              </ButtonLink>
            ) : onOpen ? (
              <Button variant="primary" onClick={onOpen} icon={<MapIcon size={16} aria-hidden="true" />}>
                {t("item.view")}
              </Button>
            ) : null}
            {actions}
            {menu.length ? (
              <Dropdown
                label={t("app.moreActions")}
                triggerVariant="secondary"
                triggerClassName="rgl-item__more"
                trigger={<MoreHorizontal size={18} aria-hidden="true" />}
                items={menu}
              />
            ) : null}
          </div>
        </div>
        <CollectionThumbnail className="rgl-item__thumb" collection={c} loading="eager" />
      </header>
      <div className="rgl-item__body">
        <div className="rgl-item__main">
          <Tabs label={t("kind.map")} tabs={tabs} />
        </div>
        <aside className="rgl-item__side" aria-label={t("webmap.aboutThisMap")}>
          <ItemFacts rows={facts} headingLevel={(headingLevel + 1) as 2 | 3 | 4} />
          <ItemTags tags={map.tags ?? []} headingLevel={(headingLevel + 1) as 2 | 3 | 4} />
          {link ? (
            <CopyList className="rgl-item__card" heading={t("app.share")} headingLevel={(headingLevel + 1) as 2 | 3 | 4}>
              <CopyRow name="Map link" url={link} />
            </CopyList>
          ) : null}
        </aside>
      </div>
      {canDelete ? (
        <ConfirmDialog
          open={deleting}
          onClose={() => setDeleting(false)}
          kind="danger"
          heading={t("app.deleteThisMap")}
          confirmLabel={t("app.deleteMap")}
          onConfirm={async () => {
            await webMaps!.remove(record.id);
            await reloadWebMaps();
            onDeleted?.();
          }}
        >
          <p>&ldquo;{map.title}&rdquo; is deleted for everyone it is shared with. Its layers stay in the catalog.</p>
        </ConfirmDialog>
      ) : null}
    </article>
  );
}
