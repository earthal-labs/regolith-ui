import { Select } from "../ui/Select";
import { LayoutGrid, List, SearchX, SlidersHorizontal } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  discover,
  isListed,
  facetOptions,
  FACET_KEYS,
  kindLabel,
  toggleFacet,
  type CatalogSort,
  type FacetKey,
  type FacetSelection,
} from "../catalog/discovery";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { Chip } from "../ui/Chip";
import { Dialog } from "../ui/Dialog";
import { SearchBox } from "../ui/SearchBox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { CatalogHero, type CatalogHeroProps } from "./CatalogHero";
import { CollectionCard, DatasetCard, type DatasetCardProps } from "./DatasetCard";
import { FacetGroup } from "./FacetGroup";
import { Pagination } from "../ui/Pagination";
import { Button, IconButton } from "../ui/Button";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

export interface DataCatalogProps {
  /** Called when a dataset is opened (its item page, a map…). */
  onOpen: (collection: PortolanCollection) => void;
  /** A banner with a big search and topic shortcuts. `true` uses the catalog's own title and description. */
  hero?: boolean | Pick<CatalogHeroProps, "title" | "text" | "topics" | "headingLevel" | "loading">;
  /** Filters in the side panel, in order. A filter with fewer than two choices hides itself. */
  facets?: FacetKey[];
  /** Default "grid". */
  defaultLayout?: "grid" | "list";
  /** The order at start. Default "relevance". */
  defaultSort?: CatalogSort;
  /** Only these collections. Default every collection. */
  collectionIds?: string[];
  /** Heading level of the card titles. Default 3 (2 when there's no hero and the page has its own h1). */
  headingLevel?: 2 | 3 | 4;
  /**
   * Shown between the hero and the results while nobody is searching or filtering, e.g. `<FeaturedContent />`. It
   * goes away once someone searches, so results come first.
   */
  featured?: ReactNode;
  /** Start with this search (a search from the home page). */
  initialQuery?: string;
  /** Buttons at the start of the results toolbar, e.g. "Add data" for people who may add content. */
  actions?: ReactNode;
  /** Change what a card shows, e.g. add a badge or swap the description. */
  card?: (collection: PortolanCollection) => Partial<DatasetCardProps>;
  /** Cards per page, with page numbers under them. Default 6 (three columns, two rows); 0 shows them all. */
  pageSize?: number;
  /**
   * Size the grid of cards to the window on wide screens, so a page of six fills the space under the tool bar (down to
   * a sensible minimum, past which the page scrolls). For a page that is the whole screen, like the portal's Datasets.
   */
  fill?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const DEFAULT_FACETS: FacetKey[] = ["kind", "group", "provider", "keyword", "license"];
const SORTS = [
  { value: "relevance", label: "catalog.sortRelevance" },
  { value: "updated", label: "catalog.sortUpdated" },
  { value: "title", label: "catalog.sortName" },
] as const satisfies readonly { value: CatalogSort; label: MessageKey }[];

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
  featured,
  actions,
  initialQuery,
  pageSize = 6,
  fill = false,
  className,
}: DataCatalogProps) {
  const t = useT();
  const { collections: all, status, error, getCollection, catalog } = usePortolan();
  const [query, setQuery] = useState(initialQuery ?? "");
  const [selection, setSelection] = useState<FacetSelection>({});
  const [sort, setSort] = useState<CatalogSort>(defaultSort);
  const [layout, setLayout] = useState(defaultLayout);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(0);

  const collections = useMemo(
    () => (collectionIds ? collectionIds.map(getCollection).filter((c): c is PortolanCollection => !!c) : all.filter(isListed)),
    [all, collectionIds, getCollection],
  );
  const results = useMemo(() => discover(collections, { query, selection, sort }), [collections, query, selection, sort]);
  // A new search, filter or sort starts again at the first page; a shorter list never leaves you past its end.
  useEffect(() => setPage(0), [query, selection, sort]);
  const pages = pageSize > 0 ? Math.max(1, Math.ceil(results.length / pageSize)) : 1;
  const current = Math.min(page, pages - 1);
  const shown = pageSize > 0 ? results.slice(current * pageSize, (current + 1) * pageSize) : results;
  const resultsRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const [room, setRoom] = useState<number | null>(null);
  const filling = fill && layout === "grid";
  const noResults = results.length === 0;
  // The room from the top of the grid to the bottom of the window, less the page numbers and the page's padding,
  // measured before paint so the cards don't visibly resize.
  useLayoutEffect(() => {
    if (!filling) return;
    const measure = () => {
      const el = gridRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      setRoom(Math.floor(window.innerHeight - top - (pages > 1 ? 88 : 32)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [filling, pages, status, noResults]);
  const fillStyle = filling && room !== null ? ({ "--rgl-fill": `${room}px` } as CSSProperties) : undefined;
  const gridClass = `rgl-discover__grid rgl-discover__grid--${layout}${filling ? " rgl-discover__grid--fill" : ""}`;
  const turn = (p: number) => {
    setPage(p);
    // Back to the top of the results, not the top of the page, so the cards just picked are in view.
    const top = resultsRef.current?.getBoundingClientRect().top;
    if (top !== undefined && top < 0) resultsRef.current?.scrollIntoView?.({ block: "start" });
  };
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
      <Notice kind="error" title={t("catalog.loadFailed")}>
        {error?.message}
      </Notice>
    );
  const loading = status === "loading";

  const sortSelect = (inDialog: boolean) => (
    <Select
      className={inDialog ? "rgl-discover__dialogsort" : "rgl-discover__sort"}
      size={inDialog ? "md" : "sm"}
      hideLabel={!inDialog}
      label={t("catalog.sortBy")}
      value={sort}
      onChange={setSort}
      options={SORTS.map((s) => ({ value: s.value, label: t(s.label) }))}
    />
  );
  const filterPanel = (
    <div className="rgl-discover__facets">
      {groups.map((g) => (
        <FacetGroup
          key={g.key}
          title={t(FACET_KEYS[g.key])}
          format={g.key === "kind" ? (v) => kindLabel(v, t) : undefined}
          options={g.options}
          selected={selection[g.key] ?? []}
          onToggle={(v) => toggle(g.key, v)}
          limit={4}
        />
      ))}
      {!loading && !groups.length ? <p className="rgl-muted">{t("catalog.nothingToFilter")}</p> : null}
    </div>
  );

  // The catalog's own words carry its language, so screen readers speak them right in an interface of another language.
  const inCatalogLanguage = (text: string | undefined) =>
    text && catalog?.language ? (
      <span lang={catalog.language.code} dir={catalog.language.dir}>
        {text}
      </span>
    ) : (
      text
    );

  return (
    <div className={["rgl-discover", className].filter(Boolean).join(" ")}>
      {heroProps ? (
        <CatalogHero
          // While the page's own title is on its way, hold its place instead of flashing the catalog's.
          title={heroProps.loading ? undefined : (heroProps.title ?? inCatalogLanguage(catalog?.title))}
          headingLevel={heroProps.headingLevel}
          text={heroProps.loading ? undefined : (heroProps.text ?? inCatalogLanguage(firstSentence(catalog?.description)))}
          query={query}
          onQuery={setQuery}
          topics={heroProps.topics ?? topics.map((t) => t.value)}
          selectedTopics={selection.keyword ?? []}
          onTopic={(t) => toggle("keyword", t)}
          loading={loading || heroProps.loading}
        />
      ) : null}
      {featured && !filtering ? <div className="rgl-discover__featured">{featured}</div> : null}
      <div className="rgl-discover__layout">
        <aside className="rgl-discover__side" aria-label={t("catalog.filters")}>
          <div className="rgl-discover__sidehead">
            <h2 className="rgl-discover__sidetitle">{t("catalog.filters")}</h2>
            {active.length ? (
              <Button variant="link" size="sm" onClick={() => setSelection({})}>
                {t("catalog.clear")}
              </Button>
            ) : null}
          </div>
          {loading ? <Skeleton lines={8} /> : filterPanel}
        </aside>
        <section className="rgl-discover__results" aria-label={t("catalog.datasets")} ref={resultsRef}>
          <div className="rgl-discover__toolbar">
            {heroProps ? null : (
              <SearchBox className="rgl-discover__search" label={t("catalog.search")} placeholder={t("catalog.search")} value={query} onChange={setQuery} />
            )}
            {/* The page's actions (Add data) lead the row; the count is for screen readers only. */}
            {actions ? <div className="rgl-discover__actions">{actions}</div> : null}
            <p className="rgl-discover__count rgl-visually-hidden" role="status">
              {loading
                ? t("catalog.loading")
                : filtering && results.length !== collections.length
                  ? t("catalog.countOf", { count: results.length, total: collections.length })
                  : t("catalog.count", { count: results.length })}
            </p>
            <div className="rgl-discover__controls">
              <Button className="rgl-discover__filterbtn" onClick={() => setFiltersOpen(true)} icon={<SlidersHorizontal size={16} aria-hidden="true" />}>
                <span className="rgl-trim">{t("catalog.filters")}</span>
                {active.length ? (
                  <span className="rgl-discover__badge">
                    <span className="rgl-trim">{active.length}</span>
                  </span>
                ) : null}
              </Button>
              {sortSelect(false)}
              <div className="rgl-discover__layoutbtns" role="group" aria-label={t("catalog.layout")}>
                <IconButton
                  label={t("catalog.grid")}
                  icon={<LayoutGrid size={16} aria-hidden="true" />}
                  aria-pressed={layout === "grid"}
                  onClick={() => setLayout("grid")}
                />
                <IconButton
                  label={t("catalog.list")}
                  icon={<List size={16} aria-hidden="true" className="rgl-mirror" />}
                  aria-pressed={layout === "list"}
                  onClick={() => setLayout("list")}
                />
              </div>
            </div>
          </div>
          {active.length ? (
            <ul className="rgl-discover__active" aria-label={t("catalog.filtersOn")}>
              {active.map((a) => (
                <li key={`${a.key}:${a.value}`}>
                  <Chip
                    kind="brand"
                    onRemove={() => toggle(a.key, a.value)}
                    removeLabel={t("catalog.filterChip", { value: a.key === "kind" ? kindLabel(a.value, t) : a.value })}
                  >
                    {a.key === "kind" ? kindLabel(a.value, t) : a.value}
                  </Chip>
                </li>
              ))}
              <li>
                <Button variant="link" size="sm" onClick={() => setSelection({})}>
                  {t("filter.clearAll")}
                </Button>
              </li>
            </ul>
          ) : null}
          {loading ? (
            <ul ref={gridRef} className={gridClass} style={fillStyle} aria-hidden="true">
              {Array.from({ length: pageSize > 0 ? Math.min(pageSize, 6) : 6 }, (_, i) => (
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
              heading={filtering ? t("catalog.noMatch") : t("catalog.empty")}
              headingLevel={headingLevel}
              action={filtering ? <Button onClick={clear}>{t("catalog.clearAll")}</Button> : null}
            >
              {filtering ? <p>{t("catalog.tryFewer")}</p> : null}
            </EmptyState>
          ) : (
            <>
              <ul ref={gridRef} className={gridClass} style={fillStyle}>
                {shown.map((c) => (
                  <li key={c.id}>
                    <CollectionCard collection={c} layout={layout} headingLevel={headingLevel} onOpen={() => onOpen(c)} {...card?.(c)} />
                  </li>
                ))}
                {/* A short last page keeps a full page's shape, so its cards are the same size as on every other page. */}
                {filling && pageSize > 0
                  ? Array.from({ length: Math.max(0, pageSize - shown.length) }, (_, i) => (
                      // An invisible empty card: its text and footer take the same room as a real card's, so the rows
                      // split the window the same way as on a full page.
                      <li key={`spacer-${i}`} className="rgl-discover__spacer" aria-hidden="true">
                        <DatasetCard title={"\u00a0"} layout={layout} headingLevel={headingLevel} />
                      </li>
                    ))
                  : null}
              </ul>
              <Pagination page={current} pages={pages} onPage={turn} label={t("catalog.pages")} />
            </>
          )}
        </section>
      </div>
      {filtersOpen ? (
        <Dialog
          open
          onClose={() => setFiltersOpen(false)}
          heading={t("catalog.filters")}
          className="rgl-discover__dialog"
          footer={
            <>
              <Button onClick={() => setSelection({})} disabled={!active.length}>
                {t("catalog.clear")}
              </Button>
              <Button variant="primary" onClick={() => setFiltersOpen(false)}>
                {t("catalog.show", { count: results.length })}
              </Button>
            </>
          }
        >
          {/* On phones the sort lives here, with the filters, so the tool bar is just Add data and Filters. */}
          {sortSelect(true)}
          {filterPanel}
        </Dialog>
      ) : null}
    </div>
  );
}
