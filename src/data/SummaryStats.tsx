import { useMemo } from "react";
import { formatNumber } from "../catalog/legend";
import { Loader, Notice } from "../layout/feedback";
import { numericValues, useFeatureRows } from "./useFeatureRows";

export type Statistic = "count" | "sum" | "mean" | "min" | "max";

export interface SummaryStatsProps {
  /** The id of the catalog collection to use. */
  collectionId: string;
  /** A number column to summarise; leave out to show only the feature count. */
  column?: string;
  /** Which figures to show, in order. Default ["count", "sum", "mean"] (or just "count" without a column). */
  stats?: Statistic[];
  /** Only features in the map view. Default false. */
  inView?: boolean;
  /** Label for the unit after sums and means, e.g. "acres". */
  unit?: string;
  /** How to name the column in labels ("Total area"); default the column name. */
  columnLabel?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Whole numbers with separators below a million, then 1.2M style. */
export function formatFigure(n: number): string {
  if (Math.abs(n) >= 1e6) return formatNumber(n);
  const abs = Math.abs(n);
  return n.toLocaleString(undefined, { maximumFractionDigits: abs < 10 ? 2 : abs < 100 ? 1 : 0 });
}

const NAMES: Record<Statistic, string> = { count: "Features", sum: "Total", mean: "Average", min: "Smallest", max: "Largest" };

/**
 * Headline numbers (count, total, average, range) for a collection's GeoParquet data.
 * Follows the shared filter, and the map view with `inView`.
 */
export function SummaryStats({ collectionId, column, stats, inView = false, unit, columnLabel, className }: SummaryStatsProps) {
  const data = useFeatureRows(collectionId, { inView });
  const show = stats ?? (column ? (["count", "sum", "mean"] as Statistic[]) : (["count"] as Statistic[]));
  const values = useMemo(() => (column ? numericValues(data.rows, column) : []), [data.rows, column]);
  const classes = ["rgl-stats", className].filter(Boolean).join(" ");

  if (data.status === "none") return null;
  if (data.status === "too-big") return <Notice kind="info" title="Too large to summarise in the browser" />;
  if (data.status === "error")
    return (
      <Notice kind="error" title="Couldn't read the data">
        {data.error}
      </Notice>
    );
  if (data.status === "loading") return <Loader label="Reading data" />;

  const figure = (s: Statistic): string => {
    if (s === "count") return data.rows.length.toLocaleString();
    if (!values.length) return "—";
    const sum = values.reduce((a, b) => a + b, 0);
    const n = s === "sum" ? sum : s === "mean" ? sum / values.length : s === "min" ? Math.min(...values) : Math.max(...values);
    return formatFigure(n);
  };

  return (
    <dl className={classes}>
      {show.map((s) => (
        <div key={s} className="rgl-stat">
          <dt className="rgl-stat__label">{s === "count" ? NAMES.count : `${NAMES[s]} ${columnLabel ?? column ?? ""}`.trim()}</dt>
          <dd className="rgl-stat__value">
            {figure(s)}
            {s !== "count" && unit ? <span className="rgl-stat__unit"> {unit}</span> : null}
          </dd>
          {s === "count" && (data.filtered || inView) ? <dd className="rgl-stat__note">of {data.all.length.toLocaleString()}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
