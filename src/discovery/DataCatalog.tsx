import { LayoutGrid, List, SearchX, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { AccessBadge } from "../auth/components";
import {
  datasetFacts,
  discover,
  isListed,
  facetOptions,
  FACET_TITLES,
  toggleFacet,
  freshnessLabel,
  type CatalogSort,
  type FacetKey,
  type FacetSelection,
} from "../catalog/discovery";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { Chip } from "../ui/Chip";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { Dialog } from "../ui/Dialog";
import { SearchBox } from "../ui/SearchBox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { CatalogHero, type CatalogHeroProps } from "./CatalogHero";
import { DatasetCard, type DatasetCardProps } from "./DatasetCard";
import { FacetGroup } from "./FacetGroup";

export interface DataCatalogProps {
  /** Called when a dataset is opened (its item page, a map…). */
  onOpen: (collection: PortolanCollection) => void;
  /** A banner with a big search and topic shortcuts. `true` uses the catalog's own title and description. */
  hero?: boolean | Pick<CatalogHeroProps, "title" | "text" | "topics" | "headingLevel">;
  /** Filters in the side panel, in order. A filter with fewer than two choices hides itself. */
  facets?: FacetKey[];
  /** Default "grid". */
  defaultLayout?: "grid" | "list";
  defaultSort?: CatalogSort;
  /** Only these collections. Default every collection. */
  collectionIds?: string[];
  /** Heading level of the card titles. Default 3 (2 when there's no hero and the page has its own h1). */
  headingLevel?: 2 | 3 | 4;
  /** Change what a card shows, e.g. add a badge or swap the description. */
  card?: (collection: PortolanCollection) => Partial<DatasetCardProps>;
  className?: string;
}

const DEFAULT_FACETS: FacetKey[] = ["kind", "group", "provider", "keyword", "license"];
const SORTS: { value: CatalogSort; label: string }[] = [
  { value: "relevance", label: "Best match" },
  { value: "updated", label: "Recently updated" },
  { value: "title", label: "Name" },
];

function firstSentence(text: string | undefined): string | undefined {
  return text?.split(/(?<=\.)\s/)[0];
}

/**
 * A catalog as a marketplace: search, filters with counts (type, category, provider, tag, licence), sort, grid or list,
 * and dataset cards with image, provider, tags and freshness. Reads only plain STAC fields, so any Portolan catalog
 * works; richer `providers`, `keywords` and `updated` make it richer.
 */
export function DataCatalog({
  onOpen,
  hero,
  facets = DEFAULT_FACETS,
  defaultLayout = "grid",
  defaultSort = "relevance",
  collectionIds,
  headingLevel = 3,
  card,
  className,
}: DataCatalogProps) {
  const { collections: all, status, error, getCollection, catalog } = usePortolan();
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<FacetSelection>({});
  const [sort, setSort] = useState<CatalogSort>(defaultSort);
  const [layout, setLayout] = useState(defaultLayout);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const collections = useMemo(
    () => (collectionIds ? collectionIds.map(getCollection).filter((c): c is PortolanCollection => !!c) : all.filter(isListed)),
    [all, collectionIds, getCollection],
  );
  const results = useMemo(() => discover(collections, { query, selection, sort }), [collections, query, selection, sort]);
  const groups = useMemo(
    () =>
      facets
        .map((key) => ({ key, options: facetOptions(collections, key, selection) }))
        .filter((g) => g.options.length > 1 || (selection[g.key]?.length ?? 0) > 0),
    [collections, facets, selection],
  );
  const active = (Object.entries(selection) as [FacetKey, string[]][]).flatMap(([key, values]) => values.map((value) => ({ key, value })));
  const filtering = active.length > 0 || query.trim() !== "";
  const clear = () => {
    setSelection({});
    setQuery("");
  };
  const toggle = (key: FacetKey, value: string) => setSelection((s) => toggleFacet(s, key, value));

  const heroProps = hero ? (hero === true ? {} : hero) : null;
  const topics = useMemo(() => facetOptions(collections, "keyword").slice(0, 6), [collections]);

  if (status === "error")
    return (
      <Notice kind="error" title="Couldn't load the catalog">
        {error?.message}
      </Notice>
    );
  const loading = status === "loading";

  const filterPanel = (
    <div className="rgl-discover__facets">
      {groups.map((g) => (
        <FacetGroup key={g.key} title={FACET_TITLES[g.key]} options={g.options} selected={selection[g.key] ?? []} onToggle={(v) => toggle(g.key, v)} />
      ))}
      {!loading && !groups.length ? <p className="rgl-muted">Nothing to filter by yet.</p> : null}
    </div>
  );

  return (
    <div className={["rgl-discover", className].filter(Boolean).join(" ")}>
      {heroProps ? (
        <CatalogHero
          title={heroProps.title ?? catalog?.title}
          headingLevel={heroProps.headingLevel}
          text={heroProps.text ?? firstSentence(catalog?.description)}
          query={query}
          onQuery={setQuery}
          stats={
            loading
              ? undefined
              : [
                  { value: collections.length, label: collections.length === 1 ? "dataset" : "datasets" },
                  ...(() => {
                    const n = facetOptions(collections, "provider").length;
                    return n ? [{ value: n, label: n === 1 ? "provider" : "providers" }] : [];
                  })(),
                ]
          }
          topics={heroProps.topics ?? topics.map((t) => t.value)}
          selectedTopics={selection.keyword ?? []}
          onTopic={(t) => toggle("keyword", t)}
        />
      ) : null}
      <div className="rgl-discover__layout">
        <aside className="rgl-discover__side" aria-label="Filters">
          <div className="rgl-discover__sidehead">
            <h2 className="rgl-discover__sidetitle">Filters</h2>
            {active.length ? (
              <button type="button" className="rgl-facet__more" onClick={() => setSelection({})}>
                Clear
              </button>
            ) : null}
          </div>
          {loading ? <Skeleton lines={8} /> : filterPanel}
        </aside>
        <section className="rgl-discover__results" aria-label="Datasets">
          <div className="rgl-discover__toolbar">
            {heroProps ? null : (
              <SearchBox className="rgl-discover__search" label="Search datasets" placeholder="Search datasets" value={query} onChange={setQuery} />
            )}
            <p className="rgl-discover__count" role="status">
              {loading ? "Loading datasets…" : `${results.length} ${results.length === 1 ? "dataset" : "datasets"}`}
              {!loading && filtering && results.length !== collections.length ? <span className="rgl-muted"> of {collections.length}</span> : null}
            </p>
            <div className="rgl-discover__controls">
              <button type="button" className="rgl-button rgl-discover__filterbtn" onClick={() => setFiltersOpen(true)}>
                <SlidersHorizontal size={16} aria-hidden="true" />
                <span className="rgl-trim">Filters</span>
                {active.length ? (
                  <span className="rgl-discover__badge">
                    <span className="rgl-trim">{active.length}</span>
                  </span>
                ) : null}
              </button>
              <label className="rgl-discover__sort">
                <span className="rgl-visually-hidden">Sort by</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as CatalogSort)}>
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="rgl-discover__layoutbtns" role="group" aria-label="Layout">
                <button type="button" className="rgl-icon-button" aria-label="Grid" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}>
                  <LayoutGrid size={16} aria-hidden="true" />
                </button>
                <button type="button" className="rgl-icon-button" aria-label="List" aria-pressed={layout === "list"} onClick={() => setLayout("list")}>
                  <List size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
          {active.length ? (
            <ul className="rgl-discover__active" aria-label="Filters on">
              {active.map((a) => (
                <li key={`${a.key}:${a.value}`}>
                  <Chip kind="brand" onRemove={() => toggle(a.key, a.value)} removeLabel={`filter ${a.value}`}>
                    {a.value}
                  </Chip>
                </li>
              ))}
              <li>
                <button type="button" className="rgl-facet__more" onClick={() => setSelection({})}>
                  Clear all
                </button>
              </li>
            </ul>
          ) : null}
          {loading ? (
            <ul className={`rgl-discover__grid rgl-discover__grid--${layout}`} aria-hidden="true">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className={`rgl-dcard rgl-dcard--${layout} rgl-dcard--skeleton`}>
                  <Skeleton shape="rect" className="rgl-dcard__media" />
                  <div className="rgl-dcard__body">
                    <Skeleton width="40%" />
                    <Skeleton lines={2} />
                  </div>
                </li>
              ))}
            </ul>
          ) : results.length === 0 ? (
            <EmptyState
              icon={<SearchX size={36} />}
              heading={filtering ? "No datasets match" : "This catalog has no datasets yet"}
              headingLevel={headingLevel}
              action={
                filtering ? (
                  <button type="button" className="rgl-button" onClick={clear}>
                    Clear search and filters
                  </button>
                ) : null
              }
            >
              {filtering ? <p>Try fewer filters or another word.</p> : null}
            </EmptyState>
          ) : (
            <ul className={`rgl-discover__grid rgl-discover__grid--${layout}`}>
              {results.map((c) => {
                const f = datasetFacts(c);
                return (
                  <li key={c.id}>
                    <DatasetCard
                      layout={layout}
                      headingLevel={headingLevel}
                      title={c.title}
                      onOpen={() => onOpen(c)}
                      description={firstSentence(c.description)}
                      thumbnail={<CollectionThumbnail className="rgl-dcard__img" collection={c} loading="lazy" />}
                      publisher={f.publisher}
                      kind={f.kind}
                      tags={f.keywords}
                      badge={<AccessBadge collection={c} />}
                      meta={[freshnessLabel(f)]}
                      {...card?.(c)}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      {filtersOpen ? (
        <Dialog
          open
          onClose={() => setFiltersOpen(false)}
          heading="Filters"
          className="rgl-discover__dialog"
          footer={
            <>
              <button type="button" className="rgl-button" onClick={() => setSelection({})} disabled={!active.length}>
                Clear
              </button>
              <button type="button" className="rgl-button rgl-button--primary" onClick={() => setFiltersOpen(false)}>
                Show {results.length} {results.length === 1 ? "dataset" : "datasets"}
              </button>
            </>
          }
        >
          {filterPanel}
        </Dialog>
      ) : null}
    </div>
  );
}
