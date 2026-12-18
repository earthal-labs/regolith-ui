import { Button } from "../ui/Button";
import { useEffect, useId, useMemo, useRef, type ReactElement } from "react";
import { shortTime, stepIndexAt, timeScale } from "../catalog/time";
import { formatFigure } from "../data/SummaryStats";
import { usePortolan } from "../context/PortolanContext";
import { useJoinTable } from "./useTableJoin";
import { useI18n } from "../i18n/I18n";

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
  /** Heading. Default "`<column>` over time". */
  heading?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * One feature's value for each time in its collection's joined table (see `TableJoin`), as a bar chart drawn as a
 * table, so the numbers are readable by everyone. The current time is marked; choosing a time sets it for the map.
 * Renders nothing when the collection has no join with a time column.
 */
export function FeatureTimeline({ collectionId, featureKey, column, unit, format, heading, className }: FeatureTimelineProps): ReactElement | null {
  const { joins, time, setTime } = usePortolan();
  const { t, locale } = useI18n();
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

  // The same step the map shows: for a daily table under an hourly slider, the day that contains the slider's time.
  const current = stepIndexAt(
    series.map((s) => s.time),
    time,
  );
  // Keep the current row in view inside the list as the slider plays (without scrolling the page).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    const row = box?.querySelector<HTMLElement>(".rgl-timeline__current");
    if (!box || !row) return;
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - box.clientHeight / 2);
  }, [current, series.length]);

  if (series.length < 2) return null;
  const scale = timeScale(series.map((s) => s.time));
  const label = format ?? ((iso: string) => shortTime(iso, { scale, locale }));
  const values = series.map((s) => s.value);
  const lo = Math.min(0, ...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  // Choosing a day goes to the middle of that day where the viewer is, not to its midnight UTC (the evening before, in
  // the Americas), so the slider, the map and this row agree.
  // One width for every value, so the bars share a scale and long values never push past the edge.
  const valueWidth = `${Math.max(...series.map((s) => formatFigure(s.value, locale).length))}ch`;
  const pick = (iso: string) => setTime(scale === "date" ? dayMidpoint(iso) : iso);

  return (
    <figure className={["rgl-chart rgl-timeline", className].filter(Boolean).join(" ")} aria-labelledby={`${id}-cap`}>
      <figcaption id={`${id}-cap`} className="rgl-chart__title">
        {heading ?? t("feature.overTime", { column: col })}
        {unit ? <span className="rgl-chart__unit">{` (${unit})`}</span> : null}
      </figcaption>
      <div className="rgl-timeline__scroll" ref={scroller}>
        <table className="rgl-chart__table">
          <thead className="rgl-visually-hidden">
            <tr>
              <th scope="col">{t("time.label")}</th>
              <th scope="col">{col}</th>
            </tr>
          </thead>
          <tbody>
            {series.map((s, i) => (
              <tr key={s.time} aria-current={i === current ? "true" : undefined} className={i === current ? "rgl-timeline__current" : undefined}>
                <th scope="row" className="rgl-chart__label">
                  <Button
                    variant="link"
                    size="sm"
                    className="rgl-timeline__pick"
                    onClick={() => pick(s.time)}
                    aria-label={t("time.showOnMap", { time: label(s.time) })}
                  >
                    {label(s.time)}
                  </Button>
                </th>
                <td className="rgl-chart__cell">
                  <span className="rgl-chart__track" aria-hidden="true">
                    <span className="rgl-chart__bar" style={{ inlineSize: `${((s.value - lo) / span) * 100}%` }} />
                  </span>
                  <span className="rgl-chart__value" style={{ minInlineSize: valueWidth }}>
                    {formatFigure(s.value, locale)}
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

/** Local noon on a date's calendar day (the date read in UTC, as daily labels are). */
export function dayMidpoint(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12).toISOString();
}
