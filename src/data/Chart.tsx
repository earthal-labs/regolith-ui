import { PanelBox } from "../layout/Panel";
import { useId, useMemo, useState } from "react";
import { isNumericColumn } from "../catalog/filter";
import { Notice } from "../layout/feedback";
import { formatFigure } from "./SummaryStats";
import { numericValues, useFeatureRows, type FeatureRow } from "./useFeatureRows";
import { Select } from "../ui/Select";
import { Skeleton } from "../ui/Skeleton";
import { useT } from "../i18n/I18n";
import type { Translate } from "../i18n/core";

export type ChartAggregate = "count" | "sum" | "mean";

export interface ChartProps {
  /** The id of the catalog collection to use. */
  collectionId: string;
  /** Column to chart. Text columns are counted by value; number columns are binned into a histogram. */
  column: string;
  /** Force a kind; default picks from the column type. */
  kind?: "auto" | "category" | "histogram";
  /** For a category chart: a number column to add up or average per category, instead of counting rows. */
  valueColumn?: string;
  /** With `valueColumn`: add the values up per category ("sum", the default) or average them ("mean"). */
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
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

interface Bar {
  label: string;
  value: number;
}

function categoryBars(rows: FeatureRow[], column: string, max: number, t: Translate, valueColumn?: string, aggregate: ChartAggregate = "count"): Bar[] {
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
  return [...all.slice(0, max - 1), { label: t("chart.other", { count: rest.length }), value: reduce(restValues) }];
}

function histogramBars(values: number[], bins: number, t: Translate): Bar[] {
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
  return counts.map((value, i) => ({ label: t("legend.range", { from: formatFigure(min + i * width), to: formatFigure(min + (i + 1) * width) }), value }));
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
  const t = useT();
  const data = useFeatureRows(collectionId, { inView });
  const [column, setColumn] = useState(initialColumn);
  const id = useId();
  const meta = data.collection?.columns.find((c) => c.name === column);
  const numeric = kind === "histogram" || (kind === "auto" && isNumericColumn(meta) && !/(^|_)(id|fp|code|fid)$/i.test(column));
  const bars = useMemo(
    () => (numeric ? histogramBars(numericValues(data.rows, column), bins, t) : categoryBars(data.rows, column, maxCategories, t, valueColumn, aggregate)),
    [numeric, data.rows, column, bins, maxCategories, valueColumn, aggregate, t],
  );
  const peak = Math.max(1, ...bars.map((b) => b.value));
  const measure = numeric || !valueColumn ? t("chart.features") : t(aggregate === "mean" ? "chart.mean" : "chart.total", { column: valueColumn });
  const heading = title ?? (numeric ? t("chart.distribution", { column }) : t("chart.by", { measure, column }));
  const classes = ["rgl-chart", className].filter(Boolean).join(" ");

  if (data.status === "none")
    return (
      <PanelBox className={classes}>
        <p className="rgl-muted">{t("chart.noData")}</p>
      </PanelBox>
    );
  if (data.status === "too-big")
    return (
      <PanelBox className={classes}>
        <Notice kind="info" title={t("chart.tooLarge")} />
      </PanelBox>
    );
  if (data.status === "error")
    return (
      <PanelBox className={classes}>
        <Notice kind="error" title={t("data.readFailed")}>
          {data.error}
        </Notice>
      </PanelBox>
    );
  const loading = data.status === "loading";
  // While the data is read: the chart's own outline, with as many rows as it can hold, so what sits under it stays put.
  const placeholders = numeric ? bins : maxCategories;

  return (
    <PanelBox as="figure" className={classes} aria-labelledby={`${id}-cap`} aria-busy={loading || undefined}>
      <div className="rgl-chart__head">
        <figcaption id={`${id}-cap`} className="rgl-chart__title">
          {title ?? (data.collection ? heading : <Skeleton inline width="9em" />)}
        </figcaption>
        {columnPicker ? (
          <Select
            size="sm"
            hideLabel
            label={t("chart.column")}
            value={column}
            onChange={setColumn}
            options={(data.columns.length ? data.columns : [column]).map((c) => ({ value: c, label: c }))}
          />
        ) : null}
      </div>
      {loading ? (
        <>
          <span className="rgl-visually-hidden" role="status">
            {t("data.readingData")}&hellip;
          </span>
          <table className="rgl-chart__table" aria-hidden="true">
            <tbody>
              {Array.from({ length: placeholders }, (_, i) => (
                <tr key={i}>
                  <th className="rgl-chart__label">
                    <Skeleton inline width={`${70 - ((i * 13) % 35)}%`} />
                  </th>
                  <td className="rgl-chart__cell">
                    <Skeleton shape="rect" height="0.9rem" width={`${Math.round(72 / (1 + i * 0.6))}%`} />
                    <span className="rgl-chart__value">&nbsp;</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : bars.length === 0 ? (
        <p className="rgl-muted">{t("chart.noMatch")}</p>
      ) : (
        <table className="rgl-chart__table">
          <thead className="rgl-visually-hidden">
            <tr>
              <th scope="col">{numeric ? t("chart.range", { column }) : column}</th>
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
        {loading ? (
          <Skeleton inline width="11em" />
        ) : (
          <>
            {t("chart.foot", { shown: data.rows.length, total: data.all.length })}
            {data.filtered ? t("chart.filtered") : ""}
            {inView ? t("chart.inView") : ""}
          </>
        )}
      </p>
    </PanelBox>
  );
}
