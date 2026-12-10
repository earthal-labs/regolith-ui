import { ArrowDown, ArrowUp, Crosshair } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { isGeoParquet } from "../catalog/render";
import { formatNumber } from "../catalog/legend";
import { usePortolan } from "../context/PortolanContext";
import { Loader, Notice } from "../layout/feedback";
import { guessLabelColumn, useFeatureRows, zoomToRow } from "./useFeatureRows";

export interface AttributeTableProps {
  collectionId: string;
  /** Rows per page. Default 25. */
  pageSize?: number;
  /** Columns to show; default every non-geometry column, in catalog order. */
  columns?: string[];
  /** Start with "only rows in the map view" on. Default false. */
  defaultInView?: boolean;
  /** Largest file (bytes) to read in the browser. Default 25 MB. */
  maxBytes?: number;
  className?: string;
}

function cell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString() : formatNumber(value);
  return String(value);
}

/** The whole value as a tooltip, only for one long enough to be cut. */
function long(value: unknown): string | undefined {
  const text = cell(value);
  return text.length > 32 ? text : undefined;
}

/**
 * The rows of a collection's GeoParquet data as a sortable, searchable, paged table, filtered like the map.
 * Zoom to any row. The file is read whole in the browser, so this suits small and medium files.
 */
export function AttributeTable({ collectionId, pageSize = 25, columns: only, defaultInView = false, maxBytes = 25_000_000, className }: AttributeTableProps) {
  const { map, filters } = usePortolan();
  const ids = useId();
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
  const classes = ["rgl-panel rgl-attrtable", className].filter(Boolean).join(" ");

  // Until the catalog names the collection, an empty box in the table's place: a docked table keeps its height from the
  // first frame instead of pushing the map up when it arrives.
  if (!collection) return <div className={`${classes} rgl-attrtable--pending`} aria-hidden="true" />;
  if (!asset)
    return (
      <div className={classes}>
        <p className="rgl-muted">This collection has no GeoParquet data to tabulate.</p>
      </div>
    );
  if (status === "too-big")
    return (
      <div className={classes}>
        <Notice kind="info" title="Too large to open in the browser">
          The data file is {(asset.size! / 1e6).toFixed(0)} MB. Download it from the files list to explore it.
        </Notice>
      </div>
    );
  if (error)
    return (
      <div className={classes}>
        <Notice kind="error" title="Couldn't read the data">
          {error}
        </Notice>
      </div>
    );
  if (status !== "ready")
    return (
      <div className={classes}>
        <Loader label={`Reading ${collection.title}`} />
      </div>
    );

  return (
    <div className={classes}>
      <div className="rgl-attrtable__toolbar">
        <div className="rgl-field">
          <label htmlFor={`${ids}-q`}>Search</label>
          <input id={`${ids}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <label className="rgl-check">
          <input type="checkbox" checked={inView} onChange={(e) => setInView(e.target.checked)} /> Only rows in the map view
        </label>
        <span className="rgl-muted" role="status">
          {shown.length.toLocaleString()} of {data.all.length.toLocaleString()} rows{data.filtered ? " (filtered)" : ""}
        </span>
      </div>
      <div className="rgl-attrtable__scroll" tabIndex={0} role="region" aria-label={`${collection.title} table`}>
        <table className="rgl-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="rgl-visually-hidden">Zoom</span>
              </th>
              {columns.map((c) => {
                const dir = sort?.column === c ? sort.dir : 0;
                return (
                  <th key={c} scope="col" aria-sort={dir === 1 ? "ascending" : dir === -1 ? "descending" : undefined}>
                    <button
                      type="button"
                      className="rgl-sort"
                      title={describe.get(c)}
                      onClick={() => setSort(dir === 1 ? { column: c, dir: -1 } : dir === -1 ? null : { column: c, dir: 1 })}
                    >
                      {c}
                      {dir === 1 ? <ArrowUp size={14} aria-hidden="true" /> : dir === -1 ? <ArrowDown size={14} aria-hidden="true" /> : null}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {current.map((r) => (
              <tr key={r.id}>
                <td>
                  <button
                    type="button"
                    className="rgl-icon-button"
                    aria-label={`Zoom to ${labelColumn ? cell(r.props[labelColumn]) : `row ${r.id + 1}`}`}
                    disabled={!map || !r.bbox}
                    onClick={() => zoomToRow(map, r)}
                  >
                    <Crosshair size={16} aria-hidden="true" />
                  </button>
                </td>
                {columns.map((c) => (
                  // One line per row: a long value is cut with an ellipsis and shown whole on hover.
                  <td key={c} title={long(r.props[c])}>
                    {cell(r.props[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav className="rgl-pager" aria-label="Table pages">
        <button type="button" className="rgl-button" onClick={() => setPage((p) => p - 1)} disabled={page === 0}>
          <span className="rgl-trim">Previous</span>
        </button>
        <span className="rgl-muted">
          Page {page + 1} of {pages}
        </span>
        <button type="button" className="rgl-button" onClick={() => setPage((p) => p + 1)} disabled={page >= pages - 1}>
          <span className="rgl-trim">Next</span>
        </button>
      </nav>
    </div>
  );
}
