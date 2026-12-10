import { useMemo, useState, type ElementType } from "react";
import { isListed } from "../catalog/discovery";
import { isWebMap } from "../catalog/webmap";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { Loader, Notice } from "../layout/feedback";
import { AccessBadge } from "../auth/components";
import { SearchBox } from "../ui/SearchBox";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";

export interface CollectionGalleryProps {
  /** Called when a card is opened (go to its item page, add it to a map…). */
  onOpen: (collection: PortolanCollection) => void;
  /** Heading level of each card title. Default 3. */
  headingLevel?: 2 | 3 | 4;
  /** Show the search box. Default true. */
  searchable?: boolean;
  /** Only these collections, in this order. Default every collection. */
  collectionIds?: string[];
  className?: string;
}

function firstSentence(text: string | undefined): string | undefined {
  return text?.split(/(?<=\.)\s/)[0];
}

/** The catalog as a grid of cards, each with its thumbnail, title and one line; for a data portal's home page. */
export function CollectionGallery({ onOpen, headingLevel = 3, searchable = true, collectionIds, className }: CollectionGalleryProps) {
  const { collections, status, error, getCollection } = usePortolan();
  const [query, setQuery] = useState("");
  const Title = `h${headingLevel}` as ElementType;
  // Datasets only: web maps open in a map viewer, not as a dataset.
  const datasets = useMemo(() => collections.filter((c) => isListed(c) && !isWebMap(c)), [collections]);
  const list = useMemo(() => {
    const base = collectionIds ? collectionIds.map(getCollection).filter((c): c is PortolanCollection => !!c) : datasets;
    const q = query.trim().toLowerCase();
    return q ? base.filter((c) => `${c.title} ${c.description ?? ""} ${c.keywords.join(" ")}`.toLowerCase().includes(q)) : base;
  }, [datasets, collectionIds, getCollection, query]);

  if (status === "loading") return <Loader label="Loading catalog" />;
  if (status === "error")
    return (
      <Notice kind="error" title="Couldn't load the catalog">
        {error?.message}
      </Notice>
    );

  return (
    <div className={["rgl-gallery", className].filter(Boolean).join(" ")}>
      {searchable ? (
        <SearchBox
          className="rgl-gallery__search"
          label="Search datasets"
          placeholder={`Search ${datasets.length} datasets`}
          value={query}
          onChange={setQuery}
        />
      ) : null}
      {list.length === 0 ? <p className="rgl-muted">No datasets match &ldquo;{query}&rdquo;.</p> : null}
      <ul className="rgl-gallery__grid">
        {list.map((c) => (
          <li key={c.id} className="rgl-card">
            <CollectionThumbnail className="rgl-card__thumb" collection={c} loading="lazy" />
            <div className="rgl-card__body">
              <Title className="rgl-card__title">
                <button type="button" className="rgl-card__link" onClick={() => onOpen(c)}>
                  {c.title}
                </button>
              </Title>
              <AccessBadge collection={c} />
              {c.description ? <p className="rgl-card__text">{firstSentence(c.description)}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
