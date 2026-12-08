import { Search } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { usePortolan } from "../context/PortolanContext";
import { useFeatureRows, zoomToRow, type FeatureRow } from "./useFeatureRows";

export interface FeatureSearchProps {
  collectionId: string;
  /** Columns to match against. Default: the column that names a feature (NAME, title…). */
  searchColumns?: string[];
  /** Column shown as the result's title. Default: the first search column. */
  labelColumn?: string;
  /** Column shown under the title, e.g. a state or district. */
  detailColumn?: string;
  /** Visible label. Default "Find a feature". */
  label?: string;
  placeholder?: string;
  /** Most results listed at once. Default 8. */
  maxResults?: number;
  /** Zoom the map to the chosen feature. Default true. */
  zoomOnSelect?: boolean;
  onSelect?: (row: FeatureRow) => void;
  className?: string;
}

/**
 * Type-ahead search over a collection's GeoParquet attributes (a WAI-ARIA combobox).
 * Picking a result zooms the map to it. Honors the collection's shared filter.
 */
export function FeatureSearch({
  collectionId,
  searchColumns,
  labelColumn,
  detailColumn,
  label = "Find a feature",
  placeholder,
  maxResults = 8,
  zoomOnSelect = true,
  onSelect,
  className,
}: FeatureSearchProps) {
  const { map } = usePortolan();
  const data = useFeatureRows(collectionId);
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const columns = useMemo(() => searchColumns ?? (data.labelColumn ? [data.labelColumn] : []), [searchColumns, data.labelColumn]);
  const title = labelColumn ?? columns[0];

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const starts: FeatureRow[] = [];
    const contains: FeatureRow[] = [];
    for (const r of data.rows) {
      const values = columns.map((c) => String(r.props[c] ?? "").toLowerCase());
      if (values.some((v) => v.startsWith(q))) starts.push(r);
      else if (values.some((v) => v.includes(q))) contains.push(r);
      if (starts.length >= maxResults) break;
    }
    return [...starts, ...contains].slice(0, maxResults);
  }, [query, data.rows, columns, maxResults]);

  const choose = (row: FeatureRow) => {
    setQuery(String(row.props[title ?? ""] ?? ""));
    setOpen(false);
    setActive(-1);
    if (zoomOnSelect) zoomToRow(map, row);
    onSelect?.(row);
  };

  const expanded = open && query.trim() !== "";
  const listId = `${id}-list`;
  const ready = data.status === "ready";
  return (
    <div className={["rgl-fsearch", className].filter(Boolean).join(" ")}>
      <label htmlFor={`${id}-input`} className="rgl-fsearch__label">
        {label}
      </label>
      <div className="rgl-fsearch__box">
        <Search size={16} aria-hidden="true" className="rgl-fsearch__icon" />
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={expanded && active >= 0 ? `${id}-opt-${active}` : undefined}
          placeholder={placeholder ?? (ready ? `Search ${data.rows.length.toLocaleString()} features` : "Loading…")}
          disabled={data.status === "none" || data.status === "too-big" || data.status === "error"}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Enter" && expanded) {
              const pick = results[active >= 0 ? active : 0];
              if (pick) {
                e.preventDefault();
                choose(pick);
              }
            } else if (e.key === "Escape") {
              if (expanded) setOpen(false);
              else setQuery("");
            }
          }}
        />
      </div>
      <ul id={listId} role="listbox" aria-label={label} className="rgl-fsearch__list" hidden={!expanded}>
        {results.map((r, i) => (
          <li
            key={r.id}
            id={`${id}-opt-${i}`}
            role="option"
            aria-selected={i === active}
            className="rgl-fsearch__option"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(r)}
            onMouseMove={() => setActive(i)}
          >
            <span className="rgl-fsearch__title">{String(r.props[title ?? ""] ?? `Feature ${r.id + 1}`)}</span>
            {detailColumn && r.props[detailColumn] != null ? <span className="rgl-fsearch__detail">{String(r.props[detailColumn])}</span> : null}
          </li>
        ))}
        {expanded && results.length === 0 ? (
          <li role="option" aria-selected={false} aria-disabled="true" className="rgl-fsearch__empty">
            {ready ? "No matches" : "Loading…"}
          </li>
        ) : null}
      </ul>
      <span className="rgl-visually-hidden" role="status">
        {expanded && ready ? `${results.length} result${results.length === 1 ? "" : "s"}` : ""}
      </span>
    </div>
  );
}
