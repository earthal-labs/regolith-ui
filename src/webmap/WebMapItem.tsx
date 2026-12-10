import { Bookmark, CalendarClock, CalendarPlus, Layers, Map as MapIcon, Trash2 } from "lucide-react";
import { useState, type ElementType, type ReactElement, type ReactNode } from "react";
import { AccessBadge } from "../auth/components";
import { datasetFacts, freshnessLabel } from "../catalog/discovery";
import { safeHref } from "../catalog/url";
import { webMapOf } from "../catalog/webmap";
import { useCollection, usePortolan } from "../context/PortolanContext";
import { HeroBackdrop } from "../discovery/HeroParts";
import { Tabs } from "../layout/Tabs";
import { Avatar } from "../ui/Avatar";
import { CapIcon } from "../ui/CapIcon";
import { Chip } from "../ui/Chip";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { Thumbnail } from "../ui/Thumbnail";

export interface WebMapItemProps {
  /** The web map's id (as listed in the catalog's collections). */
  mapId: string;
  headingLevel?: 1 | 2 | 3;
  /** Where "Open in Map Viewer" goes, e.g. `./?webmap=<id>`. */
  openHref?: string;
  /** Or handle "Open in Map Viewer" in the app. */
  onOpen?: () => void;
  /** Open a layer's dataset page. Without it, layers are listed as text. */
  onOpenLayer?: (collectionId: string) => void;
  /** Called after the map was deleted (Delete shows for people who may edit it, when the app saves maps). */
  onDeleted?: () => void;
  /** More buttons beside Open (Share…). */
  actions?: ReactNode;
  className?: string;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** A web map's item page: what it shows, who made it, its layers, and a button to open it in the map viewer. */
export function WebMapItem({ mapId, headingLevel = 2, openHref, onOpen, onOpenLayer, onDeleted, actions, className }: WebMapItemProps): ReactElement | null {
  const c = useCollection(mapId);
  const { getCollection, webMaps, reloadWebMaps } = usePortolan();
  const [deleting, setDeleting] = useState(false);
  const record = webMapOf(c);
  if (!c || !record) return null;
  const { map } = record;
  const Heading = `h${headingLevel}` as ElementType;
  const Sub = `h${headingLevel + 1}` as ElementType;
  const info = datasetFacts(c);
  const freshness = freshnessLabel(info);
  const canDelete = !!webMaps && record.source === "saved" && !!record.canEdit;
  const topFirst = [...map.layers].reverse();
  // The same at-a-glance tiles as a dataset's page; what doesn't fit goes in the Details card.
  const glance: { icon: ElementType; label: string; value: string }[] = [
    { icon: Layers, label: "Layers", value: map.layers.length.toLocaleString() },
    ...(map.bookmarks?.length ? [{ icon: Bookmark, label: "Bookmarks", value: map.bookmarks.length.toLocaleString() }] : []),
    ...(info.created ? [{ icon: CalendarPlus, label: "Created", value: formatDate(info.created) }] : []),
    ...(info.updated ? [{ icon: CalendarClock, label: "Updated", value: formatDate(info.updated) }] : []),
    { icon: MapIcon, label: "Basemap", value: map.basemap === null ? "None" : map.basemap ? "Custom" : "Default" },
  ].slice(0, 4);
  const shown = new Set(glance.map((g) => g.label));
  const facts: [string, string][] = [
    ...(record.source === "catalog" ? [["Published by", "The catalog"] as [string, string]] : []),
    ...(info.created && !shown.has("Created") ? [["Created", formatDate(info.created)] as [string, string]] : []),
    ...(info.updated && !shown.has("Updated") ? [["Updated", formatDate(info.updated)] as [string, string]] : []),
    ...(!shown.has("Basemap") ? [["Basemap", map.basemap === null ? "None" : map.basemap ? "Custom" : "Default"] as [string, string]] : []),
  ];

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
                <button type="button" className="rgl-linkbutton" onClick={() => onOpenLayer(l.collection)}>
                  {name}
                </button>
              ) : (
                <span>{name}</span>
              )}
              {!dataset ? (
                <span className="rgl-muted"> (no longer in the catalog)</span>
              ) : l.visible === false ? (
                <span className="rgl-muted"> (off at start)</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
  const tabs = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <div className="rgl-item__prose">
          {map.description ? <p>{map.description}</p> : map.summary ? <p>{map.summary}</p> : <p className="rgl-muted">No description.</p>}
        </div>
      ),
    },
    { id: "layers", label: `Layers (${map.layers.length})`, content: map.layers.length ? layerList : <p className="rgl-muted">This map has no layers yet.</p> },
  ];

  return (
    <article className={["rgl-item rgl-mapitem", className].filter(Boolean).join(" ")}>
      <header className="rgl-item__header rgl-hero">
        <HeroBackdrop />
        <div className="rgl-item__head">
          <p className="rgl-item__kind">
            <span className="rgl-item__kindpill">
              <MapIcon size={14} aria-hidden="true" />
              <span className="rgl-trim">Web map</span>
            </span>
            <AccessBadge collection={c} />
          </p>
          <Heading className="rgl-item__title">{map.title}</Heading>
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
          <div className="rgl-item__actions">
            {openHref ? (
              <a className="rgl-button rgl-button--primary" href={safeHref(openHref)} onClick={onOpen ? (e) => (e.preventDefault(), onOpen()) : undefined}>
                <CapIcon>
                  <MapIcon size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Open in Map Viewer</span>
              </a>
            ) : onOpen ? (
              <button type="button" className="rgl-button rgl-button--primary" onClick={onOpen}>
                <CapIcon>
                  <MapIcon size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Open in Map Viewer</span>
              </button>
            ) : null}
            {actions}
            {canDelete ? (
              <button type="button" className="rgl-button" onClick={() => setDeleting(true)}>
                <CapIcon>
                  <Trash2 size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Delete</span>
              </button>
            ) : null}
          </div>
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
          <Tabs label="Map" tabs={tabs} />
        </div>
        <aside className="rgl-item__side" aria-label="About this map">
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
          {map.tags?.length ? (
            <section className="rgl-item__card">
              <Sub className="rgl-item__subtitle">Tags</Sub>
              <ul className="rgl-item__tags">
                {map.tags.map((k) => (
                  <li key={k}>
                    <Chip size="sm">{k}</Chip>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
      {canDelete ? (
        <ConfirmDialog
          open={deleting}
          onClose={() => setDeleting(false)}
          kind="danger"
          heading="Delete this map?"
          confirmLabel="Delete map"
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
