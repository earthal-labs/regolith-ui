import { Database, Files, Grid3x3, LineChart, Map as MapIcon, Shapes, Table2 } from "lucide-react";
import type { ElementType, ReactElement, ReactNode } from "react";
import { AccessBadge } from "../auth/components";
import { datasetFacts, freshnessLabel } from "../catalog/discovery";
import type { PortolanCollection } from "../catalog/types";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { safeHref } from "../catalog/url";
import { Avatar } from "../ui/Avatar";
import { CapIcon } from "../ui/CapIcon";
import { Chip } from "../ui/Chip";
import { Thumbnail } from "../ui/Thumbnail";
import { firstSentence, textField } from "../data/itemSections";
import { useItemByline } from "./itemOwners";

export interface DatasetCardProps {
  title: string;
  /** Where the card goes. Checked with `safeHref`. With `onOpen` too, a plain click calls `onOpen` and the link serves new tabs. */
  href?: string;
  onOpen?: () => void;
  description?: string;
  /** Image URL, or your own element (a live map, a CollectionThumbnail). */
  thumbnail?: string | ReactNode;
  /** Who put it in the catalog (the uploader, not the data's source). Shown with their avatar, initials unless `image`. */
  publisher?: { name: string; image?: string | null };
  /** "Raster", "Vector", "Table", "Time series"…: a small label over the image. */
  kind?: string;
  /** The first `maxTags` show; the rest are on the item page. */
  tags?: string[];
  maxTags?: number;
  /** Short facts along the bottom, e.g. "Updated yesterday". Keep it to one or two. */
  meta?: ReactNode[];
  /** Over the image's top-right corner: an access badge, "New". */
  badge?: ReactNode;
  /** "grid" (image on top, default) or "list" (a row, image on the left). */
  layout?: "grid" | "list";
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

const KIND_ICONS: Record<string, ElementType> = {
  Map: MapIcon,
  Raster: Grid3x3,
  Vector: Shapes,
  Table: Table2,
  "Time series": LineChart,
  Files,
};

/**
 * A dataset as a card for a catalog or marketplace page: image, kind, title, who published it, a line of description, tags,
 * and a footer of facts. The whole card is one link (or button). Needs no catalog: pass plain values.
 */
export function DatasetCard({
  title,
  href,
  onOpen,
  description,
  thumbnail,
  publisher,
  kind,
  tags = [],
  maxTags = 3,
  meta = [],
  badge,
  layout = "grid",
  headingLevel = 3,
  className,
}: DatasetCardProps) {
  const Title = `h${headingLevel}` as ElementType;
  const KindIcon = (kind && KIND_ICONS[kind]) || Database;
  const link = href ? safeHref(href) : undefined;
  const shownTags = tags.slice(0, maxTags);
  const facts = meta.filter((m) => m !== null && m !== undefined && m !== false && m !== "");
  // In a grid every card keeps the same shape, whatever it has to say: empty lines hold their place.
  const grid = layout === "grid";
  return (
    <article className={[`rgl-dcard rgl-dcard--${layout}`, className].filter(Boolean).join(" ")}>
      <div className="rgl-dcard__media">
        {typeof thumbnail === "string" || thumbnail === undefined ? (
          <Thumbnail
            className="rgl-dcard__img"
            src={thumbnail}
            loading="lazy"
            fallback={<span className="rgl-dcard__img rgl-dcard__img--empty" aria-hidden="true" />}
          />
        ) : (
          thumbnail
        )}
        {badge ? <span className="rgl-dcard__badge">{badge}</span> : null}
        {kind ? (
          <span className="rgl-dcard__kind">
            <CapIcon>
              <KindIcon size={13} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">{kind}</span>
          </span>
        ) : null}
      </div>
      <div className="rgl-dcard__main">
        <div className="rgl-dcard__body">
          <Title className="rgl-dcard__title">
            {link ? (
              <a
                className="rgl-dcard__link"
                href={link}
                onClick={
                  onOpen
                    ? (e) => {
                        // With both, a plain click stays in the app; a new-tab click follows the link.
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        onOpen();
                      }
                    : undefined
                }
              >
                {title}
              </a>
            ) : (
              <button type="button" className="rgl-dcard__link" onClick={onOpen}>
                {title}
              </button>
            )}
          </Title>
          {description ? <p className="rgl-dcard__text">{description}</p> : grid ? <p className="rgl-dcard__text" aria-hidden="true" /> : null}
          {shownTags.length ? (
            <ul className="rgl-dcard__tags" aria-label="Tags">
              {shownTags.map((t) => (
                <li key={t}>
                  <Chip size="sm">{t}</Chip>
                </li>
              ))}
            </ul>
          ) : grid ? (
            <div className="rgl-dcard__tags" aria-hidden="true" />
          ) : null}
        </div>
        {publisher || facts.length || grid ? (
          <footer className="rgl-dcard__footer">
            {publisher ? (
              <p className="rgl-dcard__publisher">
                <Avatar name={publisher.name} src={publisher.image} size="xs" decorative />
                <span className="rgl-trim">{publisher.name}</span>
              </p>
            ) : null}
            {facts.length ? (
              <ul className="rgl-dcard__meta">
                {facts.map((m, i) => (
                  <li key={i} className="rgl-trim">
                    {m}
                  </li>
                ))}
              </ul>
            ) : null}
          </footer>
        ) : null}
      </div>
    </article>
  );
}

/** A card's line of text: the collection's `regolith:summary`, or its description's first sentence. */
export function cardSummary(c: PortolanCollection): string | undefined {
  return textField(c.raw, "regolith:summary", 300) ?? firstSentence(c.description);
}

export interface CollectionCardProps extends Partial<DatasetCardProps> {
  collection: PortolanCollection;
}

/**
 * A DatasetCard filled from a collection: its thumbnail, uploader, kind, tags and freshness, as in DataCatalog. Any
 * DatasetCard prop overrides what it read.
 */
export function CollectionCard({ collection: c, ...rest }: CollectionCardProps): ReactElement {
  const f = datasetFacts(c);
  const owner = useItemByline(c.id);
  return (
    <DatasetCard
      title={c.title}
      description={cardSummary(c)}
      thumbnail={<CollectionThumbnail className="rgl-dcard__img" collection={c} loading="lazy" />}
      publisher={owner ?? f.publisher}
      kind={f.kind}
      tags={f.keywords}
      badge={<AccessBadge collection={c} />}
      meta={[freshnessLabel(f)]}
      {...rest}
    />
  );
}
