import { useId, useMemo, useState, type ElementType } from "react";
import { renderPath } from "../catalog/render";
import type { PortolanCatalog, PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";

export interface CatalogBrowserProps {
  /** Heading level for the catalog title; group headings use the next level. Default 2. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** Show the search box. Default: when the catalog has more than 6 collections. */
  searchable?: boolean;
  /** Hide collections that can't be drawn (tables, non-Mercator COGs). Default false: they're listed with a note. */
  hideUndrawable?: boolean;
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

function CollectionRow({ collection }: { collection: PortolanCollection }) {
  const { visible, setVisible, styleKeys, setStyleKey, map, problems } = usePortolan();
  const id = useId();
  const on = visible.includes(collection.id);
  const path = useMemo(() => renderPath(collection), [collection]);
  const drawable = path.kind !== "none";
  const problem = problems[collection.id] ?? (path.kind === "none" ? path.reason : undefined);
  const currentStyle = styleKeys[collection.id] ?? collection.styles[0]?.key;

  return (
    <li className="rgl-collection" data-visible={on || undefined}>
      {collection.thumbnail ? <img className="rgl-collection__thumb" src={collection.thumbnail} alt="" loading="lazy" /> : null}
      <div className="rgl-collection__body">
        <div className="rgl-collection__head">
          <input
            id={`${id}-toggle`}
            type="checkbox"
            checked={on}
            disabled={!drawable}
            onChange={(e) => setVisible(collection.id, e.target.checked)}
          />
          <label htmlFor={`${id}-toggle`} className="rgl-collection__title">
            {collection.title}
          </label>
        </div>
        {collection.description ? (
          <p className="rgl-collection__desc" title={collection.description}>
            {collection.description}
          </p>
        ) : null}
        {problem ? (
          <p className="rgl-collection__note" role={on ? "status" : undefined}>
            Can&rsquo;t draw this on the map. {problem}
          </p>
        ) : null}
        <div className="rgl-collection__actions">
          {drawable && collection.styles.length > 1 ? (
            <span className="rgl-field">
              <label htmlFor={`${id}-style`}>Style</label>
              <select id={`${id}-style`} value={currentStyle} onChange={(e) => setStyleKey(collection.id, e.target.value)}>
                {collection.styles.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.title}
                  </option>
                ))}
              </select>
            </span>
          ) : null}
          {collection.bbox && map ? (
            <button
              type="button"
              className="rgl-button rgl-button--quiet"
              onClick={() => {
                const [w, s, e, n] = collection.bbox!;
                map.fitBounds(
                  [
                    [w, s],
                    [e, n],
                  ],
                  { padding: 32, maxZoom: 14 },
                );
              }}
            >
              Zoom to<span className="rgl-visually-hidden"> {collection.title}</span>
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function Group({
  catalog,
  level,
  filter,
}: {
  catalog: PortolanCatalog;
  level: number;
  filter: (c: PortolanCollection) => boolean;
}) {
  const collections = catalog.collections.filter(filter);
  const groups = catalog.catalogs;
  const Heading = `h${Math.min(level, 6)}` as ElementType;
  const children = groups.map((g) => (
    <Group key={g.url} catalog={g} level={level + 1} filter={filter} />
  ));
  if (collections.length === 0 && groups.every((g) => !hasMatch(g, filter))) return null;
  return (
    <section className="rgl-group">
      <Heading className="rgl-group__title">{catalog.title}</Heading>
      {collections.length > 0 ? (
        <ul className="rgl-collection-list">
          {collections.map((c) => (
            <CollectionRow key={c.id} collection={c} />
          ))}
        </ul>
      ) : null}
      {children}
    </section>
  );
}

function hasMatch(catalog: PortolanCatalog, filter: (c: PortolanCollection) => boolean): boolean {
  return catalog.collections.some(filter) || catalog.catalogs.some((g) => hasMatch(g, filter));
}

/** Lists a catalog's collections, grouped by sub-catalog, with show/hide, style choice and zoom-to. */
export function CatalogBrowser({ headingLevel = 2, searchable, hideUndrawable = false, className }: CatalogBrowserProps) {
  const { catalog, collections, status, error } = usePortolan();
  const [query, setQuery] = useState("");
  const searchId = useId();
  const filter = useMemo(
    () => (c: PortolanCollection) => matches(c, query.trim()) && (!hideUndrawable || renderPath(c).kind !== "none"),
    [query, hideUndrawable],
  );
  const TitleHeading = `h${headingLevel}` as ElementType;
  const showSearch = searchable ?? collections.length > 6;

  if (status === "loading") {
    return (
      <div className={["rgl-panel rgl-catalog", className].filter(Boolean).join(" ")} aria-busy="true">
        <p className="rgl-muted" role="status">
          Loading catalog&hellip;
        </p>
      </div>
    );
  }
  if (status === "error" || !catalog) {
    return (
      <div className={["rgl-panel rgl-catalog", className].filter(Boolean).join(" ")}>
        <p className="rgl-error" role="alert">
          Couldn&rsquo;t load the catalog. {error?.message}
        </p>
      </div>
    );
  }

  const anyMatch = hasMatch(catalog, filter);
  return (
    <div className={["rgl-panel rgl-catalog", className].filter(Boolean).join(" ")}>
      <TitleHeading className="rgl-panel__title">{catalog.title}</TitleHeading>
      {showSearch ? (
        <div className="rgl-field rgl-field--block">
          <label htmlFor={searchId}>Filter collections</label>
          <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      ) : null}
      {catalog.collections.filter(filter).length > 0 ? (
        <ul className="rgl-collection-list">
          {catalog.collections.filter(filter).map((c) => (
            <CollectionRow key={c.id} collection={c} />
          ))}
        </ul>
      ) : null}
      {catalog.catalogs.map((g) => (
        <Group key={g.url} catalog={g} level={headingLevel + 1} filter={filter} />
      ))}
      {!anyMatch ? <p className="rgl-muted">No collections match &ldquo;{query}&rdquo;.</p> : null}
    </div>
  );
}
