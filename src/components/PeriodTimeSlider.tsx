import { Pause, Play } from "lucide-react";
import { useEffect, useId, useMemo, type CSSProperties, type ReactElement } from "react";
import { groupTimes, isSummaryItem, itemTimes, nearestIndex, periodKey, shortDay, shortHour, stepItems, timeTicks, type TimePeriod } from "../catalog/time";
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
  /** Milliseconds per step while playing. Default 700. */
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
  interval = 700,
  start = "latest",
  className,
}: PeriodTimeSliderProps): ReactElement {
  const { time, setTime, timeSummary, setTimeSummary, playing, setPlaying, setPlayInterval } = usePortolan();
  const { items, loading } = useItems(given ? undefined : collectionId);
  const times = useMemo(() => (given ? [...given].sort() : itemTimes(stepItems(items, period))), [given, items, period]);
  const hasSummaries = useMemo(() => items.some((i) => isSummaryItem(i, period)), [items, period]);
  const offerSummary = summary ?? hasSummaries;
  const groups = useMemo(() => groupTimes(times, period, timeZone), [times, period, timeZone]);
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

  useEffect(() => () => setPlaying(false), [setPlaying]);
  useEffect(() => {
    setPlayInterval(interval);
    if (!playing || inPeriod.length < 2) return;
    const handle = setInterval(() => setTime(inPeriod[(inPeriod.indexOf(current!) + 1) % inPeriod.length]!), interval);
    return () => clearInterval(handle);
  }, [playing, inPeriod, current, interval, setTime, setPlayInterval]);

  const pickPeriod = (steps: string[]) => {
    // Keep the same position within the period (e.g. the same hour) where the new period has it.
    setTime(steps[Math.min(Math.max(fine, 0), steps.length - 1)]!);
  };
  const setWhole = (on: boolean) => {
    setPlaying(false);
    setTimeSummary(on ? { period, timeZone } : null);
  };

  const periodName = (key: string, steps: string[]) => {
    if (period === "day") return shortDay(steps[0]!, { scale: "hour", timeZone });
    const d = new Date(steps[0]!);
    return d.toLocaleDateString(undefined, { ...(period === "month" ? { month: "short", year: "numeric" } : { year: "numeric" }), timeZone }) || key;
  };
  const stepName = (iso: string) =>
    period === "day" ? shortHour(iso, { timeZone }) : new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", timeZone });
  const ticks = period === "day" ? timeTicks(inPeriod, { scale: "hour", timeZone }, 5) : [];

  const classes = ["rgl-panel rgl-ptime", className].filter(Boolean).join(" ");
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
  const last = Math.max(1, inPeriod.length - 1);
  const at = (i: number) => (i / last) * 100;
  return (
    <div className={classes} data-playing={playing || undefined}>
      <div role="group" aria-label={PERIOD_LABEL[period]} className="rgl-ptime__periods">
        {groups.map(([key, steps]) => (
          <button key={key} type="button" className="rgl-ptime__period" aria-pressed={key === currentKey} onClick={() => pickPeriod(steps)}>
            {periodName(key, steps)}
          </button>
        ))}
      </div>
      <div className="rgl-time">
        <button
          type="button"
          className="rgl-time__play"
          aria-pressed={playing}
          aria-label={playing ? "Pause" : "Play"}
          title={playing ? "Pause" : "Play"}
          disabled={inPeriod.length < 2}
          onClick={() => {
            if (whole) setTimeSummary(null);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause size={18} aria-hidden="true" fill="currentColor" /> : <Play size={18} aria-hidden="true" fill="currentColor" />}
        </button>
        <div className="rgl-time__track" style={{ "--rgl-time-at": `${at(Math.max(0, fine))}%` } as CSSProperties}>
          <div className="rgl-ptime__head">
            <output htmlFor={id} className="rgl-time__value" aria-live={playing ? "off" : "polite"}>
              {whole ? SUMMARY_LABEL[period] : current ? stepName(current) : ""}
            </output>
            {offerSummary ? (
              <button type="button" className="rgl-ptime__whole" aria-pressed={whole} onClick={() => setWhole(!whole)}>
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
            aria-label={fineLabel}
            aria-valuetext={current ? stepName(current) : undefined}
            onChange={(e) => {
              if (whole) setWhole(false);
              setTime(inPeriod[Number(e.target.value)]!);
            }}
          />
          {ticks.length > 1 ? (
            <div className="rgl-time__ticks" aria-hidden="true">
              {ticks.map((t) => (
                <span key={t.index} className="rgl-time__tick" data-end={at(t.index) > 85 || undefined} style={{ left: `${at(t.index)}%` }}>
                  {t.label}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
