import { PanelBox } from "../layout/Panel";
import { Select } from "../ui/Select";
import { MoreHorizontal } from "lucide-react";
import { isListed } from "../catalog/discovery";
import { isWebMap } from "../catalog/webmap";
import { useId, useMemo, useState, type ElementType, type ReactNode } from "react";
import { zoomToBBox } from "../catalog/geo";
import { renderPath } from "../catalog/render";
import type { PortolanCatalog, PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { Accordion, AccordionItem } from "../ui/Accordion";
import { Dropdown } from "../ui/Dropdown";
import { Flow } from "../ui/Flow";
import { SearchBox } from "../ui/SearchBox";
import { Switch } from "../ui/Switch";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { useT } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";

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
  /** Extra class names on the outer element, for your own styles. */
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
export function collectionKind(c: PortolanCollection, t: Translate = english): string {
  const path = renderPath(c);
  const rows = c.raw["table:row_count"];
  if (path.kind === "pmtiles" || path.kind === "geoparquet") return typeof rows === "number" ? t("kindLine.vectorRows", { n: rows }) : t("kind.vector");
  if (path.kind === "cog") return c.itemLinks.length ? t("kindLine.rasterScenes", { n: c.itemLinks.length }) : t("kind.raster");
  if (path.kind === "items") return t("kindLine.items", { n: c.itemLinks.length });
  if (path.kind === "join") return t("kindLine.join");
  if (path.code === "render.projection") return t("kindLine.rasterDownload");
  if (path.code === "render.noGeometry" || path.code === "render.tooLarge") return t("kindLine.tableDownload");
  return t("kindLine.download");
}

function CollectionRow({ collection, onDetails, showKind }: { collection: PortolanCollection; onDetails: (c: PortolanCollection) => void; showKind: boolean }) {
  const { visible, setVisible, styleKeys, setStyleKey, map, problems, getCollection } = usePortolan();
  const t = useT();
  const id = useId();
  const on = visible.includes(collection.id);
  const path = useMemo(() => renderPath(collection, getCollection), [collection, getCollection]);
  const drawable = path.kind !== "none";
  const currentStyle = styleKeys[collection.id] ?? collection.styles[0]?.key;
  const problem = on ? problems[collection.id] : undefined;

  const zoom = () => zoomToBBox(map, collection.bbox);

  return (
    <li className="rgl-row" data-on={on || undefined}>
      <CollectionThumbnail className="rgl-row__thumb" collection={collection} loading="lazy" />
      <div className="rgl-row__text">
        <span className="rgl-row__title" id={`${id}-title`}>
          {collection.title}
        </span>
        {showKind ? (
          <span className="rgl-row__meta" id={`${id}-meta`}>
            {collectionKind(collection, t)}
          </span>
        ) : !drawable ? (
          <span className="rgl-visually-hidden" id={`${id}-meta`}>
            {t("browser.notDrawable")}
          </span>
        ) : null}
        {on && drawable && collection.styles.length > 1 ? (
          <Select
            className="rgl-row__style"
            size="sm"
            hideLabel
            label={t("browser.styleFor", { name: collection.title })}
            value={currentStyle ?? ""}
            onChange={(v) => setStyleKey(collection.id, v)}
            options={collection.styles.map((st) => ({ value: st.key, label: st.title ?? st.key }))}
          />
        ) : null}
        {problem ? <span className="rgl-row__problem">{problem}</span> : null}
      </div>
      <div className="rgl-row__actions">
        <Dropdown
          label={t("browser.moreFor", { name: collection.title })}
          trigger={<MoreHorizontal size={18} aria-hidden="true" />}
          items={[
            { label: t("item.details"), onSelect: () => onDetails(collection) },
            { label: t("ui.zoomTo"), onSelect: zoom, disabled: !collection.bbox || !map },
          ]}
        />
        <Switch
          checked={on}
          disabled={!drawable}
          onChange={(v) => setVisible(collection.id, v)}
          aria-label={t("browser.show", { name: collection.title })}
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
    <ul className="rgl-catalog__list">
      {collections.map((c) => (
        <CollectionRow key={c.id} collection={c} onDetails={onDetails} showKind={showKind} />
      ))}
    </ul>
  );
}

function Groups({
  catalog,
  level,
  filter,
  onDetails,
  showKind,
}: {
  catalog: PortolanCatalog;
  level: number;
  filter: (c: PortolanCollection) => boolean;
  onDetails: (c: PortolanCollection) => void;
  showKind: boolean;
}): ReactNode {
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
export function CatalogBrowser({
  showTitle = true,
  headingLevel = 2,
  searchable,
  hideUndrawable = false,
  showKind = false,
  onShowDetails,
  className,
}: CatalogBrowserProps) {
  const { catalog, collections, status, error, getCollection } = usePortolan();
  const t = useT();
  const [query, setQuery] = useState("");
  const [details, setDetails] = useState<PortolanCollection | null>(null);
  const filter = useMemo(
    () => (c: PortolanCollection) => isListed(c) && matches(c, query.trim()) && (!hideUndrawable || renderPath(c, getCollection).kind !== "none"),
    [query, hideUndrawable, getCollection],
  );
  const TitleHeading = `h${headingLevel}` as ElementType;
  const listed = collections.filter((c) => isListed(c) && !isWebMap(c)).length;
  const showSearch = searchable ?? listed > 6;
  const classes = ["rgl-catalog", className].filter(Boolean).join(" ");
  const openDetails = onShowDetails ?? setDetails;

  if (status === "loading") {
    return (
      <PanelBox className={classes} aria-busy="true">
        <p className="rgl-muted" role="status">
          {t("browser.loading")}
        </p>
      </PanelBox>
    );
  }
  if (status === "error" || !catalog) {
    return (
      <PanelBox className={classes}>
        <p className="rgl-error" role="alert">
          {t("browser.loadFailed")} {error?.message}
        </p>
      </PanelBox>
    );
  }

  return (
    <PanelBox className={classes}>
      <Flow
        detail={details ? <CollectionInfo collectionId={details.id} headingLevel={(headingLevel + 1) as 3} /> : undefined}
        onBack={() => setDetails(null)}
        backLabel={t("browser.all")}
      >
        {showTitle ? <TitleHeading className="rgl-catalog__title">{catalog.title}</TitleHeading> : null}
        {showSearch ? <SearchBox label={t("browser.search")} placeholder={t("browser.searchN", { n: listed })} value={query} onChange={setQuery} /> : null}
        <List collections={catalog.collections.filter(filter)} onDetails={openDetails} showKind={showKind} />
        <Accordion>
          <Groups catalog={catalog} level={headingLevel + 1} filter={filter} onDetails={openDetails} showKind={showKind} />
        </Accordion>
        {!hasMatch(catalog, filter) ? <p className="rgl-muted">{t("browser.noMatch", { query })}</p> : null}
      </Flow>
    </PanelBox>
  );
}
