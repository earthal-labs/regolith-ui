import { useMemo } from "react";
import { formatNumber } from "../catalog/legend";
import { Notice } from "../layout/feedback";
import { Skeleton } from "../ui/Skeleton";
import { numericValues, useFeatureRows } from "./useFeatureRows";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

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
export function formatFigure(n: number, locale?: string): string {
  if (Math.abs(n) >= 1e6) return formatNumber(n);
  const abs = Math.abs(n);
  return n.toLocaleString(locale, { maximumFractionDigits: abs < 10 ? 2 : abs < 100 ? 1 : 0 });
}

const NAMES = { count: "stats.count", sum: "stats.sum", mean: "stats.mean", min: "stats.min", max: "stats.max" } as const satisfies Record<
  Statistic,
  MessageKey
>;

/**
 * Headline numbers (count, total, average, range) for a collection's GeoParquet data.
 * Follows the shared filter, and the map view with `inView`.
 */
export function SummaryStats({ collectionId, column, stats, inView = false, unit, columnLabel, className }: SummaryStatsProps) {
  const t = useT();
  const data = useFeatureRows(collectionId, { inView });
  const show = stats ?? (column ? (["count", "sum", "mean"] as Statistic[]) : (["count"] as Statistic[]));
  const values = useMemo(() => (column ? numericValues(data.rows, column) : []), [data.rows, column]);
  const classes = ["rgl-stats", className].filter(Boolean).join(" ");

  if (data.status === "none") return null;
  if (data.status === "too-big") return <Notice kind="info" title={t("stats.tooLarge")} />;
  if (data.status === "error")
    return (
      <Notice kind="error" title={t("data.readFailed")}>
        {data.error}
      </Notice>
    );
  const loading = data.status === "loading";

  const figure = (s: Statistic): string => {
    if (s === "count") return data.rows.length.toLocaleString(t.locale);
    if (!values.length) return "—";
    const sum = values.reduce((a, b) => a + b, 0);
    const n = s === "sum" ? sum : s === "mean" ? sum / values.length : s === "min" ? Math.min(...values) : Math.max(...values);
    return formatFigure(n, t.locale);
  };

  // While the data is read, the same cards with their labels and a placeholder for each number: nothing under them moves
  // when the numbers land.
  return (
    <dl className={classes} aria-busy={loading || undefined}>
      {show.map((s, i) => (
        <div key={s} className="rgl-stat">
          <dt className="rgl-stat__label">
            {s === "count" ? t(NAMES.count) : t("stats.of", { stat: t(NAMES[s]), column: columnLabel ?? column ?? "" }).trim()}
          </dt>
          {loading ? (
            <dd className="rgl-stat__value">
              {i === 0 ? (
                <span className="rgl-visually-hidden" role="status">
                  {t("data.readingData")}&hellip;
                </span>
              ) : null}
              <Skeleton inline />
            </dd>
          ) : (
            <dd className="rgl-stat__value">
              {figure(s)}
              {s !== "count" && unit ? <span className="rgl-stat__unit"> {unit}</span> : null}
            </dd>
          )}
          {s === "count" && (data.filtered || inView) ? (
            <dd className="rgl-stat__note">{loading ? <Skeleton inline /> : t("stats.ofTotal", { total: data.all.length })}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
