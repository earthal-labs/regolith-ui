import { PanelBox } from "../layout/Panel";
import { ArrowDown, ArrowUp, Crosshair } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { isGeoParquet } from "../catalog/render";
import { formatValue } from "../catalog/legend";
import { usePortolan } from "../context/PortolanContext";
import { Loader, Notice } from "../layout/feedback";
import { guessLabelColumn, useFeatureRows, zoomToRow, type FeatureRow } from "./useFeatureRows";
import { openParquetPager, ParquetTooLargeError, type ParquetPager } from "../catalog/parquetPages";
import { orderRows, type ColumnRanks } from "../catalog/tableOrder";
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
   * (only the rows shown, without geometry), as long as one page fetches no more than this.
   */
  maxBytes?: number;
  /**
   * The most (bytes) one search or sort of a larger file may read. Default 100 MB. A search reads the columns that
   * could hold the text and a sort reads its column; the page then reads the parts of the file that hold its rows.
   * Past this the table says the file is too large to search or sort, and stays as it is.
   */
  maxQueryBytes?: number;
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
 * Zoom to any row. A small or medium file is read whole in the browser; a larger one in parts: a page of rows at a
 * time, and for a search or a sort only the columns it needs.
 */
export function AttributeTable({
  collectionId,
  pageSize = 25,
  columns: only,
  defaultInView = false,
  maxBytes = 25_000_000,
  maxQueryBytes = 100_000_000,
  className,
}: AttributeTableProps) {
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
        maxQueryBytes={maxQueryBytes}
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
  maxQueryBytes: number;
}

type Sort = { column: string; dir: 1 | -1 };

/** What the table is asked to show. `quiet` marks a step back after a refusal, which leaves the notice up. */
interface PagedAsk {
  query: string;
  sort: Sort | null;
  page: number;
  quiet?: boolean;
}

/** What the table shows: the rows of one page, and the search and sort they came from. */
interface PagedView {
  text: string;
  query: string;
  sort: Sort | null;
  page: number;
  rows: FeatureRow[];
  /** Rows in all: the matches of a search, or the whole file. */
  total: number;
}

// How long after the last keystroke a search starts: each one reads from the file.
const SEARCH_DELAY = 300;
// Pages read ahead where that costs nothing more (rows in a part of the file being read anyway).
const PAGES_AHEAD = 40;
// A read shorter than this shows no progress bar: one that flashes past is only noise.
const PROGRESS_DELAY = 200;

/**
 * A file too large to read whole, read in parts: the footer first, then only the byte ranges of the rows on the page
 * (geometry left out). A search reads the columns that could hold the text, a sort reads its one column, and the page
 * then reads the rows they point to, wherever those sit in the file; each stops at `maxQueryBytes` and says so. The
 * map's filters need every row in memory, so they are not offered here. When a page in file order would still mean
 * fetching more than `maxBytes` (a file written as one huge row group), or the server can't serve ranges, it falls
 * back to the download notice.
 */
function PagedRows({ className, title, href, size, pageSize, columns: only, describe, maxBytes, maxQueryBytes }: PagedRowsProps) {
  const t = useT();
  const { map } = usePortolan();
  const [pager, setPager] = useState<ParquetPager | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [ask, setAsk] = useState<PagedAsk>({ query: "", sort: null, page: 0 });
  const [view, setView] = useState<PagedView | null>(null);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState<{ what: "search" | "sort"; done: number } | null>(null);
  const [slow, setSlow] = useState(false);
  const [refused, setRefused] = useState<"search" | "sort" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const typing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let live = true;
    setPager(null);
    setFailed(false);
    setView(null);
    setText("");
    setAsk({ query: "", sort: null, page: 0 });
    setRefused(null);
    openParquetPager(href)
      .then((p) => live && setPager(p))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      clearTimeout(typing.current);
    };
  }, [href]);

  const columns = useMemo(() => only ?? pager?.columns ?? [], [only, pager]);
  // Compared by name below: an app may pass a new array of the same names on every render.
  const columnKey = columns.join("\n");
  // What the next read starts from, without being a reason to read again.
  const latest = useRef({ text, view, columns });
  useEffect(() => {
    latest.current = { text, view, columns };
  });

  useEffect(() => {
    if (!pager) return;
    const control = new AbortController();
    const { query, sort, page } = ask;
    // A search, a sort and the page's rows are read one after the other: each is a step of the one progress bar.
    const steps = (query ? 1 : 0) + (sort ? 1 : 0) + 1;
    let step = 0;
    const follow = (what: "search" | "sort") => {
      const from = step++ / steps;
      return {
        maxBytes: maxQueryBytes,
        signal: control.signal,
        onProgress: (read: number, total: number) => setProgress({ what, done: from + (total ? read / total : 0) / steps }),
      };
    };
    /** Runs a read that may be turned down for its size: null then, and any other failure is thrown on. */
    const within = async <T,>(read: Promise<T>): Promise<T | null> => {
      try {
        return await read;
      } catch (e) {
        if (e instanceof ParquetTooLargeError) return null;
        throw e;
      }
    };
    const was = latest.current.view;
    setPending(true);
    setError(null);
    const late = setTimeout(() => setSlow(true), PROGRESS_DELAY);

    (async () => {
      const matches = query ? await within(pager.search(query, latest.current.columns, follow("search"))) : null;
      const ranks: ColumnRanks | null = sort ? await within(pager.rank(sort.column, follow("sort"))) : null;
      const turnedDown = sort && !ranks ? "sort" : query && !matches ? "search" : null;
      const order = orderRows(pager.numRows, matches, ranks && sort ? { ranks, dir: sort.dir } : null);
      const total = order ? order.length : pager.numRows;
      const start = page * pageSize;
      const end = Math.min(start + pageSize, total);

      let rows: FeatureRow[];
      if (order) {
        const ids = order.subarray(start, end);
        const what = ranks ? "sort" : "search";
        const read = await within(pager.readRows(ids, { ...follow(what), also: order.subarray(end, end + PAGES_AHEAD * pageSize) }));
        if (control.signal.aborted) return;
        if (!read) {
          // The rows are spread over more of the file than one read may fetch: say so, and stay on what is shown.
          setRefused(what);
          if (was) setAsk({ query, sort: was.sort, page: was.page, quiet: true });
          return;
        }
        rows = read.map((r, i) => ({ id: ids[i]!, props: r.props, bbox: r.bbox }));
      } else {
        if (pager.bytesFor(start, end) > maxBytes) {
          if (!control.signal.aborted) setFailed(true);
          return;
        }
        rows = (await pager.read(start, end)).map((r, i) => ({ id: start + i, props: r.props, bbox: r.bbox }));
      }
      if (control.signal.aborted) return;
      setView({ text: matches ? latest.current.text : "", query: matches ? query : "", sort: ranks ? sort : null, page, rows, total });
      if (turnedDown) setRefused(turnedDown);
      else if (!ask.quiet) setRefused(null);
      // A sort that was turned down goes back to no sort, so the headers say what the rows are.
      if (sort && !ranks) setAsk({ query, sort: null, page, quiet: true });
    })()
      .catch((e: unknown) => {
        if (!control.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        // A read that was stopped for the next one leaves the bar up: the next one carries on from it.
        if (control.signal.aborted) return;
        clearTimeout(late);
        setPending(false);
        setSlow(false);
        setProgress(null);
      });
    return () => {
      clearTimeout(late);
      control.abort();
    };
  }, [pager, ask, pageSize, maxBytes, maxQueryBytes, columnKey]);

  if (failed) return <TooBig className={className} bytes={size} />;
  if (error)
    return (
      <PanelBox className={className}>
        <Notice kind="error" title={t("data.readFailed")}>
          {error}
        </Notice>
      </PanelBox>
    );
  if (!pager || !view)
    return (
      <PanelBox className={className}>
        <Loader label={t("data.reading", { name: title })} />
      </PanelBox>
    );

  const onText = (value: string) => {
    setText(value);
    clearTimeout(typing.current);
    const query = value.trim().toLowerCase();
    const apply = () => setAsk((a) => (a.query === query ? a : { query, sort: a.sort, page: 0 }));
    // An emptied box answers at once: there is nothing to read.
    if (query) typing.current = setTimeout(apply, SEARCH_DELAY);
    else apply();
  };
  const onSort = (column: string) => {
    const dir = ask.sort?.column === column ? ask.sort.dir : 0;
    setAsk({ query: ask.query, sort: dir === 1 ? { column, dir: -1 } : dir === -1 ? null : { column, dir: 1 }, page: 0 });
  };
  /** Stops a search or a sort part way and goes back to what the table shows. */
  const cancel = () => {
    clearTimeout(typing.current);
    setText(view.text);
    setAsk({ query: view.query, sort: view.sort, page: view.page, quiet: true });
  };

  const start = view.page * pageSize;
  return (
    <PanelBox className={`${className} rgl-attrtable--paged`}>
      <div className="rgl-attrtable__toolbar">
        <SearchBox label={t("table.search")} placeholder={t("table.search")} value={text} onChange={onText} />
        {/* The count and the note keep their place under the progress of a read, so the table below doesn't move. */}
        <div className="rgl-attrtable__state" data-reading={progress && slow ? "" : undefined}>
          <span className="rgl-muted" role="status">
            {view.query
              ? t("table.count", { shown: view.total, total: pager.numRows })
              : t("table.rows", { from: start + 1, to: Math.min(start + pageSize, view.total), total: view.total })}
          </span>
          <span className="rgl-muted">{t("table.paged")}</span>
          {progress && slow ? (
            <div className="rgl-attrtable__reading">
              <ProgressBar size="sm" label={t(progress.what === "search" ? "table.searching" : "table.sorting")} value={progress.done} />
              <Button size="sm" variant="quiet" onClick={cancel}>
                {t("ui.cancel")}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      {refused ? (
        <Notice className="rgl-attrtable__refused" title={t(refused === "search" ? "table.tooLargeToSearch" : "table.tooLargeToSort")}>
          {t("table.downloadToExplore")}
        </Notice>
      ) : null}
      <RowsTable
        title={title}
        columns={columns}
        rows={view.rows}
        describe={describe}
        labelColumn={guessLabelColumn(columns)}
        map={map}
        sort={ask.sort}
        onSort={onSort}
        busy={pending}
      />
      <Pagination
        className="rgl-attrtable__pages"
        label={t("table.pages")}
        page={ask.page}
        pages={Math.max(1, Math.ceil(view.total / pageSize))}
        onPage={(page) => setAsk({ query: ask.query, sort: ask.sort, page })}
      />
    </PanelBox>
  );
}
