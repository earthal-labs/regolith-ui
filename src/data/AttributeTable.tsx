import { PanelBox } from "../layout/Panel";
import { ArrowDown, ArrowUp, Crosshair } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isGeoParquet } from "../catalog/render";
import { formatValue } from "../catalog/legend";
import { usePortolan } from "../context/PortolanContext";
import { Loader, Notice } from "../layout/feedback";
import { guessLabelColumn, useFeatureRows, zoomToRow, type FeatureRow } from "./useFeatureRows";
import { openParquetPager, type ParquetPager } from "../catalog/parquetPages";
import type { FitsBounds } from "../catalog/geo";
import { IconButton } from "../ui/Button";
import { Checkbox } from "../ui/Choice";
import { Pagination } from "../ui/Pagination";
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
   * (only the rows shown, without geometry), as long as one page fetches no more than this.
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
 * Zoom to any row. A small or medium file is read whole in the browser; a larger one a page at a time.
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
        className={classes}
        title={collection.title}
        href={asset.href}
        size={asset.size}
        pageSize={pageSize}
        columns={only ?? (collection.columns.length ? columns : undefined)}
        describe={describe}
        maxBytes={maxBytes}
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
        onSort={(column) => {
          const dir = sort?.column === column ? sort.dir : 0;
          setSort(dir === 1 ? { column, dir: -1 } : dir === -1 ? null : { column, dir: 1 });
        }}
      />
      <Pagination className="rgl-attrtable__pages" label={t("table.pages")} page={page} pages={pages} onPage={setPage} />
    </PanelBox>
  );
}

interface RowsTableProps {
  title: string;
  columns: string[];
  rows: FeatureRow[];
  describe: Map<string, string | undefined>;
  labelColumn: string | undefined;
  map: FitsBounds | null;
  /** The sorted column; with `onSort`, the headers sort. */
  sort?: { column: string; dir: 1 | -1 } | null;
  onSort?: (column: string) => void;
  busy?: boolean;
}

/** The scrolling table itself: a zoom button and one line per row. */
function RowsTable({ title, columns, rows, describe, labelColumn, map, sort, onSort, busy }: RowsTableProps) {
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
                  disabled={!map || !r.bbox}
                  onClick={() => zoomToRow(map, r)}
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
}

/**
 * A file too large to read whole, read a page at a time: the footer first, then only the byte ranges of the rows on
 * the page (geometry left out). Search, sorting and the map's filters need every row, so they are not offered here.
 * When a page would still mean fetching more than `maxBytes` (a file written as one huge row group), or the server
 * can't serve ranges, it falls back to the download notice.
 */
function PagedRows({ className, title, href, size, pageSize, columns: only, describe, maxBytes }: PagedRowsProps) {
  const t = useT();
  const { map } = usePortolan();
  const [pager, setPager] = useState<ParquetPager | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<FeatureRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setPager(null);
    setFailed(false);
    openParquetPager(href)
      .then((p) => live && setPager(p))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [href]);

  const start = page * pageSize;
  const end = pager ? Math.min(start + pageSize, pager.numRows) : start;
  const fits = !!pager && pager.bytesFor(start, end) <= maxBytes;
  useEffect(() => {
    if (!pager || !fits) return;
    let live = true;
    setError(null);
    pager
      .read(start, end)
      .then((page) => live && setRows(page.map((r, i) => ({ id: start + i, props: r.props, bbox: r.bbox }))))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [pager, fits, start, end]);

  if (failed || (pager && !fits)) return <TooBig className={className} bytes={size} />;
  if (error)
    return (
      <PanelBox className={className}>
        <Notice kind="error" title={t("data.readFailed")}>
          {error}
        </Notice>
      </PanelBox>
    );
  if (!pager || !rows)
    return (
      <PanelBox className={className}>
        <Loader label={t("data.reading", { name: title })} />
      </PanelBox>
    );
  const columns = only ?? pager.columns;
  const loading = rows[0]?.id !== start;
  return (
    <PanelBox className={`${className} rgl-attrtable--paged`}>
      <div className="rgl-attrtable__toolbar">
        <span className="rgl-muted" role="status">
          {t("table.rows", { from: start + 1, to: end, total: pager.numRows })}
        </span>
        <span className="rgl-muted">{t("table.paged")}</span>
      </div>
      <RowsTable title={title} columns={columns} rows={rows} describe={describe} labelColumn={guessLabelColumn(columns)} map={map} busy={loading} />
      <Pagination className="rgl-attrtable__pages" label={t("table.pages")} page={page} pages={Math.ceil(pager.numRows / pageSize)} onPage={setPage} />
    </PanelBox>
  );
}
