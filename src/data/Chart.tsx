import { useId, useMemo, useState } from "react";
import { isNumericColumn } from "../catalog/filter";
import { Loader, Notice } from "../layout/feedback";
import { formatFigure } from "./SummaryStats";
import { numericValues, useFeatureRows, type FeatureRow } from "./useFeatureRows";

export type ChartAggregate = "count" | "sum" | "mean";

export interface ChartProps {
  collectionId: string;
  /** Column to chart. Text columns are counted by value; number columns are binned into a histogram. */
  column: string;
  /** Force a kind; default picks from the column type. */
  kind?: "auto" | "category" | "histogram";
  /** For a category chart: a number column to add up or average per category, instead of counting rows. */
  valueColumn?: string;
  aggregate?: ChartAggregate;
  /** Histogram bins. Default 8. */
  bins?: number;
  /** Categories shown before the rest are grouped as "Other". Default 8. */
  maxCategories?: number;
  /** Only features in the map view. Default false. */
  inView?: boolean;
  /** Let the reader pick the column from a list. */
  columnPicker?: boolean;
  /** Heading above the chart; default names the column. */
  title?: string;
  className?: string;
}

interface Bar {
  label: string;
  value: number;
}

function categoryBars(rows: FeatureRow[], column: string, max: number, valueColumn?: string, aggregate: ChartAggregate = "count"): Bar[] {
  const groups = new globalThis.Map<string, number[]>();
  for (const r of rows) {
    const raw = r.props[column];
    const key = raw === null || raw === undefined || raw === "" ? "(blank)" : String(raw);
    const v = valueColumn ? Number(r.props[valueColumn]) : 1;
    if (!Number.isFinite(v)) continue;
    const list = groups.get(key) ?? [];
    list.push(v);
    groups.set(key, list);
  }
  const reduce = (vs: number[]) =>
    aggregate === "mean" ? vs.reduce((a, b) => a + b, 0) / vs.length : aggregate === "sum" || valueColumn ? vs.reduce((a, b) => a + b, 0) : vs.length;
  const all = [...groups].map(([label, vs]) => ({ label, value: reduce(vs), vs })).sort((a, b) => b.value - a.value);
  if (all.length <= max) return all;
  const rest = all.slice(max - 1);
  const restValues = rest.flatMap((b) => b.vs);
  return [...all.slice(0, max - 1), { label: `Other (${rest.length})`, value: reduce(restValues) }];
}

function histogramBars(values: number[], bins: number): Bar[] {
  if (!values.length) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === max) return [{ label: formatFigure(min), value: values.length }];
  const width = (max - min) / bins;
  const counts = new Array<number>(bins).fill(0);
  for (const v of values) counts[Math.min(bins - 1, Math.floor((v - min) / width))]! += 1;
  return counts.map((value, i) => ({ label: `${formatFigure(min + i * width)} to ${formatFigure(min + (i + 1) * width)}`, value }));
}

/**
 * A bar chart of one column of a collection's GeoParquet data that follows the shared filter
 * (and, optionally, the map view). Drawn as a table with bars, so screen readers get the numbers.
 */
export function Chart({
  collectionId,
  column: initialColumn,
  kind = "auto",
  valueColumn,
  aggregate,
  bins = 8,
  maxCategories = 8,
  inView = false,
  columnPicker = false,
  title,
  className,
}: ChartProps) {
  const data = useFeatureRows(collectionId, { inView });
  const [column, setColumn] = useState(initialColumn);
  const id = useId();
  const meta = data.collection?.columns.find((c) => c.name === column);
  const numeric = kind === "histogram" || (kind === "auto" && isNumericColumn(meta) && !/(^|_)(id|fp|code|fid)$/i.test(column));
  const bars = useMemo(
    () => (numeric ? histogramBars(numericValues(data.rows, column), bins) : categoryBars(data.rows, column, maxCategories, valueColumn, aggregate)),
    [numeric, data.rows, column, bins, maxCategories, valueColumn, aggregate],
  );
  const peak = Math.max(1, ...bars.map((b) => b.value));
  const measure = numeric ? "Features" : valueColumn ? `${aggregate === "mean" ? "Mean" : "Total"} ${valueColumn}` : "Features";
  const heading = title ?? (numeric ? `${column} distribution` : valueColumn ? `${measure} by ${column}` : `Features by ${column}`);
  const classes = ["rgl-panel rgl-chart", className].filter(Boolean).join(" ");

  if (data.status === "none")
    return (
      <div className={classes}>
        <p className="rgl-muted">This collection has no GeoParquet data to chart.</p>
      </div>
    );
  if (data.status === "too-big")
    return (
      <div className={classes}>
        <Notice kind="info" title="Too large to chart in the browser" />
      </div>
    );
  if (data.status === "error")
    return (
      <div className={classes}>
        <Notice kind="error" title="Couldn't read the data">
          {data.error}
        </Notice>
      </div>
    );
  if (data.status === "loading")
    return (
      <div className={classes}>
        <Loader label="Reading data" />
      </div>
    );

  return (
    <figure className={classes} aria-labelledby={`${id}-cap`}>
      <div className="rgl-chart__head">
        <figcaption id={`${id}-cap`} className="rgl-chart__title">
          {heading}
        </figcaption>
        {columnPicker ? (
          <span className="rgl-field">
            <label htmlFor={`${id}-col`} className="rgl-visually-hidden">
              Column
            </label>
            <select id={`${id}-col`} value={column} onChange={(e) => setColumn(e.target.value)}>
              {data.columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </span>
        ) : null}
      </div>
      {bars.length === 0 ? (
        <p className="rgl-muted">No features match.</p>
      ) : (
        <table className="rgl-chart__table">
          <thead className="rgl-visually-hidden">
            <tr>
              <th scope="col">{numeric ? `${column} range` : column}</th>
              <th scope="col">{measure}</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.label}>
                <th scope="row" className="rgl-chart__label" title={b.label}>
                  {b.label}
                </th>
                <td className="rgl-chart__cell">
                  <span className="rgl-chart__bar" style={{ inlineSize: `${(b.value / peak) * 100}%` }} aria-hidden="true" />
                  <span className="rgl-chart__value">{formatFigure(b.value)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="rgl-chart__foot rgl-muted">
        {data.rows.length.toLocaleString()} of {data.all.length.toLocaleString()} features
        {data.filtered ? ", filtered" : ""}
        {inView ? ", in view" : ""}
      </p>
    </figure>
  );
}
