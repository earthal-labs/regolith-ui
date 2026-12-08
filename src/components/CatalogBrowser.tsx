import { MoreHorizontal, Search } from "lucide-react";
import { useId, useMemo, useState, type ElementType, type ReactNode } from "react";
import { renderPath } from "../catalog/render";
import type { PortolanCatalog, PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { Accordion, AccordionItem } from "../ui/Accordion";
import { Dropdown } from "../ui/Dropdown";
import { Flow } from "../ui/Flow";
import { Switch } from "../ui/Switch";

export interface CatalogBrowserProps {
  /** Show the catalog's title as a heading. Default true; turn off inside a panel that already names it. */
  showTitle?: boolean;
  /** Heading level for the title; group headings use the next level. Default 2. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** Show the search box. Default: when the catalog has more than 6 collections. */
  searchable?: boolean;
  /** Hide collections that can't be drawn (tables, non-Mercator COGs). Default false. */
  hideUndrawable?: boolean;
  /** Show a short line under each title with the kind and size ("Vector · 3,235 features"). Default false. */
  showKind?: boolean;
  /** Called for "Details"; by default the browser drills in to the collection's metadata itself. */
  onShowDetails?: (collection: PortolanCollection) => void;
  className?: string;
}

function matches(c: PortolanCollection, q: string) {
  if (!q) return true;
  const hay = `${c.title} ${c.description ?? ""} ${c.keywords.join(" ")} ${c.id}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((word) => hay.includes(word));
}

/** One short line saying what a collection is: "Vector · 3,235 features", "Raster", "Table". */
export function collectionKind(c: PortolanCollection): string {
  const path = renderPath(c);
  const rows = typeof c.raw["table:row_count"] === "number" ? ` · ${(c.raw["table:row_count"] as number).toLocaleString()} features` : "";
  if (path.kind === "pmtiles" || path.kind === "geoparquet") return `Vector${rows}`;
  if (path.kind === "cog") return c.itemLinks.length ? `Raster · ${c.itemLinks.length} scenes` : "Raster";
  if (/COG/.test(path.reason)) return "Raster · download only";
  if (/table/i.test(path.reason)) return "Table · download only";
  return "Download only";
}

function CollectionRow({ collection, onDetails, showKind }: { collection: PortolanCollection; onDetails: (c: PortolanCollection) => void; showKind: boolean }) {
  const { visible, setVisible, styleKeys, setStyleKey, map, problems } = usePortolan();
  const id = useId();
  const on = visible.includes(collection.id);
  const path = useMemo(() => renderPath(collection), [collection]);
  const drawable = path.kind !== "none";
  const currentStyle = styleKeys[collection.id] ?? collection.styles[0]?.key;
  const problem = on ? problems[collection.id] : undefined;

  const zoom = () => {
    if (!collection.bbox || !map) return;
    const [w, s, e, n] = collection.bbox;
    map.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: 32, maxZoom: 14 },
    );
  };

  return (
    <li className="rgl-row" data-on={on || undefined}>
      {collection.thumbnail ? <img className="rgl-row__thumb" src={collection.thumbnail} alt="" loading="lazy" /> : <span className="rgl-row__thumb" aria-hidden="true" />}
      <div className="rgl-row__text">
        <span className="rgl-row__title" id={`${id}-title`}>
          {collection.title}
        </span>
        {showKind ? (
          <span className="rgl-row__meta" id={`${id}-meta`}>
            {collectionKind(collection)}
          </span>
        ) : !drawable ? (
          <span className="rgl-visually-hidden" id={`${id}-meta`}>
            Download only; it can't be drawn on the map.
          </span>
        ) : null}
        {on && drawable && collection.styles.length > 1 ? (
          <select
            className="rgl-row__style"
            aria-label={`Style for ${collection.title}`}
            value={currentStyle}
            onChange={(e) => setStyleKey(collection.id, e.target.value)}
          >
            {collection.styles.map((s) => (
              <option key={s.key} value={s.key}>
                {s.title}
              </option>
            ))}
          </select>
        ) : null}
        {problem ? <span className="rgl-row__problem">{problem}</span> : null}
      </div>
      <div className="rgl-row__actions">
        <Dropdown
          label={`More for ${collection.title}`}
          trigger={<MoreHorizontal size={18} aria-hidden="true" />}
          items={[
            { label: "Details", onSelect: () => onDetails(collection) },
            { label: "Zoom to", onSelect: zoom, disabled: !collection.bbox || !map },
          ]}
        />
        <Switch
          checked={on}
          disabled={!drawable}
          onChange={(v) => setVisible(collection.id, v)}
          aria-label={`Show ${collection.title} on the map`}
          aria-describedby={showKind || !drawable ? `${id}-meta` : undefined}
        />
      </div>
    </li>
  );
}

function hasMatch(catalog: PortolanCatalog, filter: (c: PortolanCollection) => boolean): boolean {
  return catalog.collections.some(filter) || catalog.catalogs.some((g) => hasMatch(g, filter));
}

function count(catalog: PortolanCatalog, filter: (c: PortolanCollection) => boolean): number {
  return catalog.collections.filter(filter).length + catalog.catalogs.reduce((n, g) => n + count(g, filter), 0);
}

function List({ collections, onDetails, showKind }: { collections: PortolanCollection[]; onDetails: (c: PortolanCollection) => void; showKind: boolean }) {
  if (collections.length === 0) return null;
  return (
    <ul className="rgl-rows">
      {collections.map((c) => (
        <CollectionRow key={c.id} collection={c} onDetails={onDetails} showKind={showKind} />
      ))}
    </ul>
  );
}

function Groups({ catalog, level, filter, onDetails, showKind }: { catalog: PortolanCatalog; level: number; filter: (c: PortolanCollection) => boolean; onDetails: (c: PortolanCollection) => void; showKind: boolean }): ReactNode {
  return catalog.catalogs
    .filter((g) => hasMatch(g, filter))
    .map((g) => (
      <AccordionItem key={g.url} heading={g.title} meta={count(g, filter)} headingLevel={Math.min(level, 6) as 3}>
        <List collections={g.collections.filter(filter)} onDetails={onDetails} showKind={showKind} />
        {g.catalogs.length ? <Groups catalog={g} level={level + 1} filter={filter} onDetails={onDetails} showKind={showKind} /> : null}
      </AccordionItem>
    ));
}

/** Lists a catalog's collections in collapsible groups: switch one on to map it; details, zoom and style are a click away. */
export function CatalogBrowser({ showTitle = true, headingLevel = 2, searchable, hideUndrawable = false, showKind = false, onShowDetails, className }: CatalogBrowserProps) {
  const { catalog, collections, status, error } = usePortolan();
  const [query, setQuery] = useState("");
  const [details, setDetails] = useState<PortolanCollection | null>(null);
  const searchId = useId();
  const filter = useMemo(
    () => (c: PortolanCollection) => matches(c, query.trim()) && (!hideUndrawable || renderPath(c).kind !== "none"),
    [query, hideUndrawable],
  );
  const TitleHeading = `h${headingLevel}` as ElementType;
  const showSearch = searchable ?? collections.length > 6;
  const classes = ["rgl-panel rgl-catalog", className].filter(Boolean).join(" ");
  const openDetails = onShowDetails ?? setDetails;

  if (status === "loading") {
    return (
      <div className={classes} aria-busy="true">
        <p className="rgl-muted" role="status">
          Loading catalog&hellip;
        </p>
      </div>
    );
  }
  if (status === "error" || !catalog) {
    return (
      <div className={classes}>
        <p className="rgl-error" role="alert">
          Couldn&rsquo;t load the catalog. {error?.message}
        </p>
      </div>
    );
  }

  return (
    <div className={classes}>
      <Flow
        detail={details ? <CollectionInfo collectionId={details.id} headingLevel={(headingLevel + 1) as 3} /> : undefined}
        onBack={() => setDetails(null)}
        backLabel="All collections"
      >
        {showTitle ? <TitleHeading className="rgl-panel__title">{catalog.title}</TitleHeading> : null}
        {showSearch ? (
          <div className="rgl-search">
            <label htmlFor={searchId} className="rgl-visually-hidden">
              Search collections
            </label>
            <Search size={16} aria-hidden="true" className="rgl-search__icon" />
            <input id={searchId} type="search" placeholder={`Search ${collections.length} collections`} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        ) : null}
        <List collections={catalog.collections.filter(filter)} onDetails={openDetails} showKind={showKind} />
        <Accordion>
          <Groups catalog={catalog} level={headingLevel + 1} filter={filter} onDetails={openDetails} showKind={showKind} />
        </Accordion>
        {!hasMatch(catalog, filter) ? <p className="rgl-muted">No collections match &ldquo;{query}&rdquo;.</p> : null}
      </Flow>
    </div>
  );
}
