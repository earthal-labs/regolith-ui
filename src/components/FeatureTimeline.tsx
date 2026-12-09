import { useId, useMemo, type ReactElement } from "react";
import { nearestIndex, shortTime, timeScale } from "../catalog/time";
import { formatFigure } from "../data/SummaryStats";
import { usePortolan } from "../context/PortolanContext";
import { useJoinTable } from "./useTableJoin";

export interface FeatureTimelineProps {
  /** Collection whose table join holds the values over time. */
  collectionId: string;
  /** The feature's key value (the join's key column), e.g. a GEOID. */
  featureKey: string | number;
  /** Column to chart. Default the join's colour column, else its first value column. */
  column?: string;
  /** Unit added to values. */
  unit?: string;
  /** Format a time label. Default the time slider's short form: "Wed 10", or "Wed 10, 3 PM" for hourly values. */
  format?: (iso: string) => string;
  /** Heading. Default "<column> over time". */
  heading?: string;
  className?: string;
}

/**
 * One feature's value for each time in its collection's joined table (see `TableJoin`), as a bar chart drawn as a
 * table, so the numbers are readable by everyone. The current time is marked; choosing a time sets it for the map.
 * Renders nothing when the collection has no join with a time column.
 */
export function FeatureTimeline({ collectionId, featureKey, column, unit, format, heading, className }: FeatureTimelineProps): ReactElement | null {
  const { joins, time, setTime } = usePortolan();
  const join = joins[collectionId];
  const { table } = useJoinTable(join?.timeColumn ? join : undefined);
  const id = useId();
  const col = column ?? join?.color?.column ?? join?.columns?.[0];

  const series = useMemo(() => {
    if (!table || !join || !col) return [];
    const out: { time: string; value: number }[] = [];
    for (const t of table.times) {
      const row = table.rows.get(t)?.find((r) => String(r[join.key]) === String(featureKey));
      const v = row?.[col];
      if (typeof v === "number" && Number.isFinite(v)) out.push({ time: t, value: v });
    }
    return out;
  }, [table, join, col, featureKey]);

  if (series.length < 2) return null;
  const scale = timeScale(series.map((s) => s.time));
  const label = format ?? ((iso: string) => shortTime(iso, { scale }));
  const values = series.map((s) => s.value);
  const lo = Math.min(0, ...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const current = nearestIndex(
    series.map((s) => s.time),
    time,
  );

  return (
    <figure className={["rgl-chart rgl-timeline", className].filter(Boolean).join(" ")} aria-labelledby={`${id}-cap`}>
      <figcaption id={`${id}-cap`} className="rgl-chart__title">
        {heading ?? `${col} over time`}
      </figcaption>
      <div className="rgl-timeline__scroll">
        <table className="rgl-chart__table">
          <thead className="rgl-visually-hidden">
            <tr>
              <th scope="col">Time</th>
              <th scope="col">{col}</th>
            </tr>
          </thead>
          <tbody>
            {series.map((s, i) => (
              <tr key={s.time} aria-current={i === current ? "true" : undefined} className={i === current ? "rgl-timeline__current" : undefined}>
                <th scope="row" className="rgl-chart__label">
                  <button type="button" className="rgl-timeline__pick" onClick={() => setTime(s.time)} aria-label={`Show ${label(s.time)} on the map`}>
                    {label(s.time)}
                  </button>
                </th>
                <td className="rgl-chart__cell">
                  <span className="rgl-chart__bar" style={{ inlineSize: `${((s.value - lo) / span) * 100}%` }} aria-hidden="true" />
                  <span className="rgl-chart__value">
                    {formatFigure(s.value)}
                    {unit ? ` ${unit}` : ""}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
