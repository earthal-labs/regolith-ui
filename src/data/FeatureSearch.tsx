import { useMemo, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Combobox } from "../ui/Combobox";
import { useFeatureRows, zoomToRow, type FeatureRow } from "./useFeatureRows";
import { useT } from "../i18n/I18n";

export interface FeatureSearchProps {
  /** The id of the catalog collection to use. */
  collectionId: string;
  /** Columns to match against. Default: the column that names a feature (NAME, title…). */
  searchColumns?: string[];
  /** Column shown as the result's title. Default: the first search column. */
  labelColumn?: string;
  /** Column shown under the title, e.g. a state or district. */
  detailColumn?: string;
  /** Visible label. Default "Find a feature". */
  label?: string;
  /** Hint text in the empty box. */
  placeholder?: string;
  /** Most results listed at once. Default 8. */
  maxResults?: number;
  /** Zoom the map to the chosen feature. Default true. */
  zoomOnSelect?: boolean;
  /** Called with the chosen feature's row (the map zooms to it first, unless `zoomOnSelect` is false). */
  onSelect?: (row: FeatureRow) => void;
  /** Extra class names on the outer element, for your own styles. */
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
  label: labelGiven,
  placeholder,
  maxResults = 8,
  zoomOnSelect = true,
  onSelect,
  className,
}: FeatureSearchProps): ReactElement {
  const t = useT();
  const label = labelGiven ?? t("search.label");
  const { map } = usePortolan();
  const data = useFeatureRows(collectionId);
  const [query, setQuery] = useState("");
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
    if (zoomOnSelect) zoomToRow(map, row);
    onSelect?.(row);
  };

  const ready = data.status === "ready";
  return (
    <Combobox
      className={className}
      label={label}
      placeholder={placeholder ?? (ready ? t("search.features", { count: data.rows.length }) : t("ui.loadingDots"))}
      disabled={data.status === "none" || data.status === "too-big" || data.status === "error"}
      query={query}
      onQueryChange={setQuery}
      options={results.map((r) => ({
        key: String(r.id),
        title: String(r.props[title ?? ""] ?? t("search.feature", { n: r.id + 1 })),
        detail: detailColumn && r.props[detailColumn] != null ? String(r.props[detailColumn]) : undefined,
      }))}
      onChoose={(i) => choose(results[i]!)}
      emptyText={ready ? t("combobox.empty") : t("ui.loadingDots")}
      statusText={ready ? undefined : ""}
    />
  );
}
