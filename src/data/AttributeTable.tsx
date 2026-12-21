import { PanelBox } from "../layout/Panel";
import { ArrowDown, ArrowUp, Crosshair } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatBytes, isGeoParquet } from "../catalog/render";
import { formatValue } from "../catalog/legend";
import { usePortolan } from "../context/PortolanContext";
import { Loader, Notice } from "../layout/feedback";
import { guessLabelColumn, useFeatureRows, zoomToRow, type FeatureRow } from "./useFeatureRows";
import { openParquetPager, type ParquetPager } from "../catalog/parquetPages";
import type { ParquetQuery, ParquetQueryPage } from "../catalog/parquetValues";
import type { FitsBounds } from "../catalog/geo";
import { Button, IconButton } from "../ui/Button";
import { Checkbox } from "../ui/Choice";
import { Pagination } from "../ui/Pagination";
import { ProgressBar } from "../ui/ProgressBar";
import { SearchBox } from "../ui/SearchBox";
import { useT } from "../i18n/I18n";

export interface AttributeTableProps {
  /** The id of the catalog collection to use. */
  collectionId: string;
  /** Rows per page. Default 25. */
  pageSize?: number;
  /** Columns to show; default every non-geometry column, in catalog order. */
  columns?: string[];
  /** Start with "only rows in the map view" on. Default false. */
  defaultInView?: boolean;
  /**
   * Largest file (bytes) to read whole in the browser. Default 25 MB. A larger GeoParquet file is read a page at a time
   * (only the rows shown, without geometry), as long as one page fetches no more than this. Searching or sorting such
   * a file reads its values whole, still without geometry, when they come to no more than this.
   */
  maxBytes?: number;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const cell = formatValue;

/** The whole value as a tooltip, only for one long enough to be cut. */
function long(value: unknown, column?: string): string | undefined {
  const text = cell(value, column);
  return text.length > 32 ? text : undefined;
}

/**
 * The rows of a collection's GeoParquet data as a sortable, searchable, paged table, filtered like the map.
 * Zoom to any row. A small or medium file is read whole in the browser; a larger one a page at a time, and its values
 * (never its geometry) once someone searches or sorts.
 */
export function AttributeTable({ collectionId, pageSize = 25, columns: only, defaultInView = false, maxBytes = 25_000_000, className }: AttributeTableProps) {
  const t = useT();
  const { map, filters } = usePortolan();
  const [inView, setInView] = useState(defaultInView);
  const data = useFeatureRows(collectionId, { inView, maxBytes });
  const { collection, status, error, labelColumn: guessed } = data;
  const asset = collection?.assets.find((a) => a.roles.includes("data") && isGeoParquet(a));
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ column: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);

  const columns = only ?? data.columns;
  const describe = useMemo(() => new Map(collection?.columns.map((c) => [c.name, c.description]) ?? []), [collection]);

  const labelColumn = only ? guessLabelColumn(only) : guessed;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = q
      ? data.rows.filter((r) =>
          columns.some((c) =>
            String(r.props[c] ?? "")
              .toLowerCase()
              .includes(q),
          ),
        )
      : data.rows;
    if (sort) {
      out = [...out].sort((a, b) => {
        const x = a.props[sort.column];
        const y = b.props[sort.column];
        if (x === y) return 0;
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
      });
    }
    return out;
  }, [data.rows, query, columns, sort]);

  const filter = filters[collectionId];
  useEffect(() => setPage(0), [query, filter, inView, sort]);
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = shown.slice(page * pageSize, page * pageSize + pageSize);
  const classes = ["rgl-attrtable", className].filter(Boolean).join(" ");

  // Until the catalog names the collection, an empty box in the table's place: a docked table keeps its height from the
  // first frame instead of pushing the map up when it arrives.
  if (!collection) return <div className={`${classes} rgl-attrtable--pending`} aria-hidden="true" />;
  if (!asset)
    return (
      <PanelBox className={classes}>
        <p className="rgl-muted">{t("table.noData")}</p>
      </PanelBox>
    );
  if (status === "too-big")
    return (
      <PagedRows
        key={asset.href}
        className={classes}
        title={collection.title}
        href={asset.href}
        size={asset.size}
        pageSize={pageSize}
        columns={only ?? (collection.columns.length ? columns : undefined)}
        describe={describe}
        maxBytes={maxBytes}
        filter={filter}
      />
    );
  if (error)
    return (
      <PanelBox className={classes}>
        <Notice kind="error" title={t("data.readFailed")}>
          {error}
        </Notice>
      </PanelBox>
    );
  if (status !== "ready")
    return (
      <PanelBox className={classes}>
        <Loader label={t("data.reading", { name: collection.title })} />
      </PanelBox>
    );

  return (
    <PanelBox className={classes}>
      <div className="rgl-attrtable__toolbar">
        <SearchBox label={t("table.search")} placeholder={t("table.search")} value={query} onChange={setQuery} />
        <Checkbox label={t("table.inView")} checked={inView} onChange={setInView} />
        <span className="rgl-muted" role="status">
          {t(data.filtered ? "table.countFiltered" : "table.count", { shown: shown.length, total: data.all.length })}
        </span>
      </div>
      <RowsTable
        title={collection.title}
        columns={columns}
        rows={current}
        describe={describe}
        labelColumn={labelColumn}
        map={map}
        sort={sort}
        onSort={(column) => setSort(nextSort(sort, column))}
      />
      <Pagination className="rgl-attrtable__pages" label={t("table.pages")} page={page} pages={pages} onPage={setPage} />
    </PanelBox>
  );
}

type Sort = { column: string; dir: 1 | -1 };

/** A click on a column's header: ascending, then descending, then as the file has it. */
function nextSort(sort: Sort | null, column: string): Sort | null {
  const dir = sort?.column === column ? sort.dir : 0;
  return dir === 1 ? { column, dir: -1 } : dir === -1 ? null : { column, dir: 1 };
}

interface RowsTableProps {
  title: string;
  columns: string[];
  rows: FeatureRow[];
  describe: Map<string, string | undefined>;
  labelColumn: string | undefined;
  map: FitsBounds | null;
  /** The sorted column; with `onSort`, the headers sort. */
  sort?: Sort | null;
  onSort?: (column: string) => void;
  /** Zooms to a row that came without its bounds: they are read when someone asks. */
  zoom?: (row: FeatureRow) => void;
  busy?: boolean;
}

/** The scrolling table itself: a zoom button and one line per row. */
function RowsTable({ title, columns, rows, describe, labelColumn, map, sort, onSort, zoom, busy }: RowsTableProps) {
  const t = useT();
  return (
    <div className="rgl-attrtable__scroll" tabIndex={0} role="region" aria-label={t("table.region", { name: title })} aria-busy={busy || undefined}>
      <table className="rgl-table">
        <thead>
          <tr>
            <th scope="col">
              <span className="rgl-visually-hidden">{t("table.zoom")}</span>
            </th>
            {columns.map((c) => {
              const dir = sort?.column === c ? sort.dir : 0;
              return (
                <th
                  key={c}
                  scope="col"
                  aria-sort={dir === 1 ? "ascending" : dir === -1 ? "descending" : undefined}
                  title={onSort ? undefined : describe.get(c)}
                >
                  {onSort ? (
                    // base-components: a sortable column header (aria-sort on the th); the library has no base table yet.
                    <button type="button" className="rgl-attrtable__sort" title={describe.get(c)} onClick={() => onSort(c)}>
                      {c}
                      {dir === 1 ? <ArrowUp size={14} aria-hidden="true" /> : dir === -1 ? <ArrowDown size={14} aria-hidden="true" /> : null}
                    </button>
                  ) : (
                    c
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <IconButton
                  label={labelColumn ? t("table.zoomTo", { name: cell(r.props[labelColumn], labelColumn) }) : t("table.zoomToRow", { row: r.id + 1 })}
                  icon={<Crosshair size={16} aria-hidden="true" />}
                  disabled={!map || !(r.bbox || zoom)}
                  onClick={() => (zoom && !r.bbox ? zoom(r) : zoomToRow(map, r))}
                />
              </td>
              {columns.map((c) => (
                // One line per row: a long value is cut with an ellipsis and shown whole on hover.
                <td key={c} title={long(r.props[c], c)}>
                  {cell(r.props[c], c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TooBig({ className, bytes }: { className: string; bytes: number | undefined }) {
  const t = useT();
  return (
    <PanelBox className={className}>
      <Notice kind="info" title={t("table.tooLarge")}>
        {bytes ? t("table.tooLargeSize", { size: Math.round(bytes / 1e6) }) + " " : null}
        {t("table.downloadToExplore")}
      </Notice>
    </PanelBox>
  );
}

interface PagedRowsProps {
  className: string;
  title: string;
  href: string;
  size: number | undefined;
  pageSize: number;
  columns?: string[];
  describe: Map<string, string | undefined>;
  maxBytes: number;
  /** The map's filter for the collection. */
  filter: unknown;
}

/**
 * A file too large to read whole, read a page at a time: the footer first, then only the byte ranges of the rows on
 * the page (geometry left out). A search, a sort or the map's filter needs every row's values, so the first one reads
 * the plain columns whole, in the background and still without geometry, when they come to no more than `maxBytes`;
 * past that the table stays a plain paged view. "Only rows in the map view" needs every row's bounds and is not offered.
 * When a page would still mean fetching more than `maxBytes` (a file written as one huge row group), or the server
 * can't serve ranges, it falls back to the download notice.
 */
function PagedRows({ className, title, href, size, pageSize, columns: only, describe, maxBytes, filter }: PagedRowsProps) {
  const t = useT();
  const { map } = usePortolan();
  const [pager, setPager] = useState<ParquetPager | null>(null);
  const [failed, setFailed] = useState(false);
  const [rows, setRows] = useState<FeatureRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort | null>(null);
  // A filter whose read was cancelled: the table shows every row until the map's filter changes.
  const [skipped, setSkipped] = useState<unknown>(undefined);
  const [found, setFound] = useState<{ key: string; page: ParquetQueryPage } | null>(null);
  const [reading, setReading] = useState<{ read: number; total: number } | null>(null);
  // Whether the values are in memory: until then the tool bar says what a search or sort will read.
  const [held, setHeld] = useState(false);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    openParquetPager(href)
      .then((p) => live && setPager(p))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [href]);

  // A search waits for a pause in typing: each one looks through every row.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const columns = only ?? pager?.columns;
  const applied = filter !== undefined && filter !== skipped ? filter : undefined;
  const query: ParquetQuery = { columns: columns ?? [], search, sort, filter: applied };
  const key = JSON.stringify(query);
  const cost = pager ? pager.queryBytes(query) : Infinity;
  const offered = cost <= maxBytes;
  const active = offered && (search !== "" || sort !== null || applied !== undefined);

  // The page belongs to what is being shown: another search or order starts from the first one.
  const [at, setAt] = useState({ key, page: 0 });
  const page = at.key === key ? at.page : 0;
  const start = page * pageSize;
  const end = pager ? Math.min(start + pageSize, pager.numRows) : start;
  const fits = !!pager && (active || pager.bytesFor(start, end) <= maxBytes);

  // The plain page the table holds, by its first row.
  const holds = rows?.[0]?.id;
  useEffect(() => {
    // While a search or sort is on, the rows come from it: the plain page is only read if the table has nothing yet.
    const from = active ? 0 : start;
    if (!pager || !fits || holds === from || (active && holds !== undefined)) return;
    let live = true;
    setError(null);
    pager
      .read(from, active ? pageSize : end)
      .then((page) => live && setRows(page.map((r, i) => ({ id: from + i, props: r.props, bbox: r.bbox }))))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [pager, fits, active, holds, start, end, pageSize]);

  const latest = useRef(query);
  latest.current = query;
  useEffect(() => {
    if (!pager || !active) {
      setFound(null);
      return;
    }
    let live = true;
    // One controller for every query that waits on the same read, so Cancel stops them all.
    const controller = (stop.current ??= new AbortController());
    pager
      .query(latest.current, start, start + pageSize, {
        signal: controller.signal,
        onProgress: (read, total) => stop.current === controller && setReading({ read, total }),
      })
      .then((result) => {
        if (!live) return;
        setFound({ key: `${key}@${start}`, page: result });
        setReading(null);
        setHeld(true);
      })
      .catch((e: unknown) => {
        if (!live || controller.signal.aborted) return;
        setReading(null);
        setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      live = false;
    };
  }, [pager, active, key, start, pageSize]);

  if (failed || (pager && !fits)) return <TooBig className={className} bytes={size} />;
  if (error)
    return (
      <PanelBox className={className}>
        <Notice kind="error" title={t("data.readFailed")}>
          {error}
        </Notice>
      </PanelBox>
    );
  if (!pager || !columns || (!rows && !found))
    return (
      <PanelBox className={className}>
        <Loader label={t("data.reading", { name: title })} />
      </PanelBox>
    );

  const cancel = () => {
    stop.current?.abort();
    stop.current = null;
    setReading(null);
    setText("");
    setSearch("");
    setSort(null);
    setSkipped(filter);
  };
  const result = active ? found : null;
  const shown: FeatureRow[] = result ? result.page.rows.map((r) => ({ id: r.row, props: r.props })) : (rows ?? []);
  const total = result ? result.page.total : pager.numRows;
  const loading = active ? result?.key !== `${key}@${start}` : rows?.[0]?.id !== start;
  const narrowed = !!result && (search !== "" || applied !== undefined);
  return (
    <PanelBox className={`${className} rgl-attrtable--paged`}>
      <div className="rgl-attrtable__toolbar">
        {offered ? <SearchBox label={t("table.search")} placeholder={t("table.search")} value={text} onChange={setText} /> : null}
        <span className="rgl-muted" role="status">
          {narrowed
            ? t(applied !== undefined ? "table.countFiltered" : "table.count", { shown: total, total: pager.numRows })
            : t("table.rows", { from: start + 1, to: Math.min(start + pageSize, total), total })}
        </span>
        {reading ? (
          <div className="rgl-attrtable__reading">
            <ProgressBar
              size="sm"
              label={t("data.readingData")}
              text={formatBytes(reading.total)}
              value={reading.total ? reading.read / reading.total : undefined}
            />
            <Button variant="quiet" size="sm" onClick={cancel}>
              {t("ui.cancel")}
            </Button>
          </div>
        ) : !offered ? (
          <span className="rgl-muted">{t("table.paged")}</span>
        ) : !held ? (
          <span className="rgl-muted">{t("table.readsFirst", { size: formatBytes(cost) ?? "" })}</span>
        ) : null}
      </div>
      <RowsTable
        title={title}
        columns={columns}
        rows={shown}
        describe={describe}
        labelColumn={guessLabelColumn(columns)}
        map={map}
        sort={offered ? sort : undefined}
        onSort={offered ? (column) => setSort(nextSort(sort, column)) : undefined}
        zoom={
          pager.hasBounds
            ? (row) =>
                void pager
                  .bounds(row.id)
                  .then((bbox) => zoomToRow(map, { ...row, bbox }))
                  .catch(() => undefined)
            : undefined
        }
        busy={loading}
      />
      <Pagination
        className="rgl-attrtable__pages"
        label={t("table.pages")}
        page={page}
        pages={Math.max(1, Math.ceil(total / pageSize))}
        onPage={(page) => setAt({ key, page })}
      />
    </PanelBox>
  );
}
