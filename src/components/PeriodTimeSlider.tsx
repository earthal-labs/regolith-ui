import { useEffect, useId, useMemo, useState, type ReactElement } from "react";
import { groupTimes, isSummaryItem, itemTimes, nearestIndex, periodKey, stepItems, type TimePeriod } from "../catalog/time";
import { useItems, usePortolan } from "../context/PortolanContext";

export interface PeriodTimeSliderProps {
  /** Take the steps from this collection's items. Items covering a whole period are its summaries. */
  collectionId?: string;
  /** Or pass the steps yourself, as ISO strings. */
  times?: string[];
  /** The coarse level picked with buttons. Default "day". */
  period?: TimePeriod;
  /** IANA time zone that period boundaries and labels use. Default "UTC". */
  timeZone?: string;
  /**
   * Offer a whole-period view ("All day"): layers show the period's summary item instead of one step.
   * Default: on when the collection has summary items. Pass false to hide it.
   */
  summary?: boolean;
  /** Start in the whole-period view when it is offered. Default true. */
  defaultSummary?: boolean;
  /** Label of the fine slider. Default "Hour" for days, "Day" for months and years. */
  label?: string;
  /** Milliseconds per step while playing. Default 1000. */
  interval?: number;
  /** Where to start when the shared time isn't a step: the latest period (default) or the first. */
  start?: "first" | "latest";
  className?: string;
}

const SUMMARY_LABEL: Record<TimePeriod, string> = { day: "All day", month: "All month", year: "All year" };
const PERIOD_LABEL: Record<TimePeriod, string> = { day: "Day", month: "Month", year: "Year" };

/**
 * Two levels of time: a row of periods (days, months or years) as a toggle group, then a slider through the steps
 * inside the chosen period, with an optional whole-period summary. Play runs through the chosen period's steps.
 */
export function PeriodTimeSlider({
  collectionId,
  times: given,
  period = "day",
  timeZone = "UTC",
  summary,
  defaultSummary = true,
  label,
  interval = 1000,
  start = "latest",
  className,
}: PeriodTimeSliderProps): ReactElement {
  const { time, setTime, timeSummary, setTimeSummary } = usePortolan();
  const { items, loading } = useItems(given ? undefined : collectionId);
  const times = useMemo(() => (given ? [...given].sort() : itemTimes(stepItems(items, period))), [given, items, period]);
  const hasSummaries = useMemo(() => items.some((i) => isSummaryItem(i, period)), [items, period]);
  const offerSummary = summary ?? hasSummaries;
  const groups = useMemo(() => groupTimes(times, period, timeZone), [times, period, timeZone]);
  const [playing, setPlaying] = useState(false);
  const id = useId();

  const index = nearestIndex(times, time);
  const current = times[index];
  const currentKey = current ? periodKey(current, period, timeZone) : undefined;
  const inPeriod = useMemo(() => groups.find(([k]) => k === currentKey)?.[1] ?? [], [groups, currentKey]);
  const fine = current ? inPeriod.indexOf(current) : -1;
  const whole = offerSummary && timeSummary?.period === period;

  // Snap onto a step, and start in the whole-period view if asked.
  useEffect(() => {
    if (times.length === 0 || (time && times.includes(time))) return;
    const startGroup = start === "latest" ? groups[groups.length - 1] : groups[0];
    setTime(time ? times[nearestIndex(times, time)]! : (startGroup?.[1][0] ?? times[0]!));
  }, [times, time, groups, setTime, start]);
  useEffect(() => {
    if (offerSummary && defaultSummary) setTimeSummary({ period, timeZone });
    return () => setTimeSummary(null);
  }, [offerSummary, defaultSummary, period, timeZone, setTimeSummary]);

  useEffect(() => {
    if (!playing || inPeriod.length < 2) return;
    const handle = setInterval(() => setTime(inPeriod[(inPeriod.indexOf(current!) + 1) % inPeriod.length]!), interval);
    return () => clearInterval(handle);
  }, [playing, inPeriod, current, interval, setTime]);

  const pickPeriod = (steps: string[]) => {
    // Keep the same position within the period (e.g. the same hour) where the new period has it.
    setTime(steps[Math.min(Math.max(fine, 0), steps.length - 1)]!);
  };
  const setWhole = (on: boolean) => {
    setPlaying(false);
    setTimeSummary(on ? { period, timeZone } : null);
  };

  const periodName = (key: string, steps: string[]) => {
    const d = new Date(steps[0]!);
    const opts: Intl.DateTimeFormatOptions =
      period === "day" ? { weekday: "short", month: "short", day: "numeric" } : period === "month" ? { month: "short", year: "numeric" } : { year: "numeric" };
    return d.toLocaleDateString(undefined, { ...opts, timeZone }) || key;
  };
  const stepName = (iso: string) =>
    new Date(iso).toLocaleString(undefined, period === "day" ? { hour: "numeric", minute: "2-digit", timeZone } : { month: "short", day: "numeric", timeZone });

  const classes = ["rgl-panel rgl-time rgl-ptime", className].filter(Boolean).join(" ");
  if (loading) {
    return (
      <div className={classes} aria-busy="true">
        <p className="rgl-muted" role="status">
          Loading dates&hellip;
        </p>
      </div>
    );
  }
  if (times.length === 0) {
    return (
      <div className={classes}>
        <p className="rgl-muted">No dates to step through.</p>
      </div>
    );
  }

  const fineLabel = label ?? (period === "day" ? "Hour" : "Day");
  return (
    <div className={classes}>
      <div role="group" aria-label={PERIOD_LABEL[period]} className="rgl-ptime__periods">
        {groups.map(([key, steps]) => (
          <button key={key} type="button" className="rgl-ptime__period" aria-pressed={key === currentKey} onClick={() => pickPeriod(steps)}>
            {periodName(key, steps)}
          </button>
        ))}
      </div>
      <div className="rgl-time__row">
        <label htmlFor={id} className="rgl-time__label">
          {fineLabel}
        </label>
        <output htmlFor={id} className="rgl-time__value" aria-live={playing ? "off" : "polite"}>
          {whole ? SUMMARY_LABEL[period] : current ? stepName(current) : ""}
        </output>
        {offerSummary ? (
          <button type="button" className="rgl-button rgl-ptime__whole" aria-pressed={whole} onClick={() => setWhole(!whole)}>
            {SUMMARY_LABEL[period]}
          </button>
        ) : null}
      </div>
      <input
        id={id}
        className="rgl-time__range"
        type="range"
        min={0}
        max={Math.max(0, inPeriod.length - 1)}
        step={1}
        value={Math.max(0, fine)}
        disabled={inPeriod.length < 2}
        aria-valuetext={current ? stepName(current) : undefined}
        onChange={(e) => {
          if (whole) setWhole(false);
          setTime(inPeriod[Number(e.target.value)]!);
        }}
      />
      <div className="rgl-time__buttons">
        <button type="button" className="rgl-button" onClick={() => setTime(inPeriod[fine - 1]!)} disabled={fine <= 0 || playing || whole}>
          Previous
        </button>
        <button
          type="button"
          className="rgl-button"
          aria-pressed={playing}
          onClick={() => {
            if (whole) setTimeSummary(null);
            setPlaying((p) => !p);
          }}
          disabled={inPeriod.length < 2}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className="rgl-button" onClick={() => setTime(inPeriod[fine + 1]!)} disabled={fine >= inPeriod.length - 1 || playing || whole}>
          Next
        </button>
        <span className="rgl-muted rgl-time__count">
          {fine + 1} of {inPeriod.length}
        </span>
      </div>
    </div>
  );
}
