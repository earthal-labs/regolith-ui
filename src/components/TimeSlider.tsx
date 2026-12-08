import { useEffect, useId, useMemo, useState, type ReactElement } from "react";
import { loadJoinTable, type TableJoin } from "../catalog/table";
import { formatTime, itemTimes, nearestIndex } from "../catalog/time";
import { useItems, usePortolan } from "../context/PortolanContext";

export interface TimeSliderProps {
  /** Take the steps from this collection's items (their `datetime` or `start_datetime`). */
  collectionId?: string;
  /** Or pass the steps yourself, as ISO strings. Takes precedence over `collectionId`. */
  times?: string[];
  label?: string;
  /** Milliseconds per step while playing. Default 1000. */
  interval?: number;
  /** Format a time for display. Default: date, plus hour when not midnight, in UTC. */
  format?: (iso: string) => string;
  /** Called with each new time (the provider's `time` is updated too). */
  onChange?: (iso: string) => void;
  /** Where to start when the shared time isn't one of the steps: the first step (default) or the latest. */
  start?: "first" | "latest";
  className?: string;
}

/** Steps or plays through a list of dates, and shares the current one through the provider. */
export function TimeSlider({
  collectionId,
  times: given,
  label = "Time",
  interval = 1000,
  format = (t) => formatTime(t),
  onChange,
  start = "first",
  className,
}: TimeSliderProps): ReactElement {
  const { time, setTime } = usePortolan();
  const { items, loading } = useItems(given ? undefined : collectionId);
  const times = useMemo(() => (given ? [...given].sort() : itemTimes(items)), [given, items]);
  const [playing, setPlaying] = useState(false);
  const id = useId();
  const index = nearestIndex(times, time);
  const current = times[index];

  // Snap the shared time onto a step once steps are known: the nearest one, or the start when there is no time yet.
  useEffect(() => {
    if (times.length === 0 || (time && times.includes(time))) return;
    setTime(!time && start === "latest" ? times[times.length - 1]! : times[nearestIndex(times, time)]!);
  }, [times, time, setTime, start]);

  useEffect(() => {
    if (!playing || times.length < 2) return;
    const handle = setInterval(() => {
      const next = times[(nearestIndex(times, time) + 1) % times.length]!;
      setTime(next);
      onChange?.(next);
    }, interval);
    return () => clearInterval(handle);
  }, [playing, times, time, interval, setTime, onChange]);

  const go = (i: number) => {
    const next = times[Math.max(0, Math.min(times.length - 1, i))];
    if (next) {
      setTime(next);
      onChange?.(next);
    }
  };

  const classes = ["rgl-panel rgl-time", className].filter(Boolean).join(" ");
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

  if (times.length === 1) {
    // One date: nothing to step through, so show it plainly.
    return (
      <div className={classes}>
        <div className="rgl-time__row">
          <span className="rgl-time__label">{label}</span>
          <span className="rgl-time__value">{format(times[0]!)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={classes}>
      <div className="rgl-time__row">
        <label htmlFor={id} className="rgl-time__label">
          {label}
        </label>
        <output htmlFor={id} className="rgl-time__value" aria-live={playing ? "off" : "polite"}>
          {current ? format(current) : ""}
        </output>
      </div>
      <input
        id={id}
        className="rgl-time__range"
        type="range"
        min={0}
        max={times.length - 1}
        step={1}
        value={index}
        disabled={times.length < 2}
        aria-valuetext={current ? format(current) : undefined}
        onChange={(e) => go(Number(e.target.value))}
      />
      <div className="rgl-time__buttons">
        <button type="button" className="rgl-button" onClick={() => go(index - 1)} disabled={index === 0 || playing}>
          Previous
        </button>
        <button type="button" className="rgl-button" aria-pressed={playing} onClick={() => setPlaying((p) => !p)} disabled={times.length < 2}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className="rgl-button" onClick={() => go(index + 1)} disabled={index === times.length - 1 || playing}>
          Next
        </button>
        <span className="rgl-muted rgl-time__count">
          {index + 1} of {times.length}
        </span>
      </div>
    </div>
  );
}

export interface CatalogTimeSliderProps extends Omit<TimeSliderProps, "collectionId" | "times"> {
  /** Collections to take dates from. Default the visible ones. */
  collectionIds?: string[];
}

/**
 * A time slider that appears only when it has something to do: over the dates of the visible collections that are
 * time series (two or more distinct item dates, or a timed table join), merged into one list. Starts at the latest date by default.
 */
export function CatalogTimeSlider({ collectionIds, start = "latest", ...props }: CatalogTimeSliderProps): ReactElement | null {
  const { visible, getCollection, getItems, joins } = usePortolan();
  const ids = collectionIds ?? visible;
  const candidates = ids.filter((id) => (getCollection(id)?.itemLinks.length ?? 0) > 1);
  // Collections coloured from a timed table (TableJoin) step through the table's times.
  const timedJoins = ids.map((id) => joins[id]).filter((j): j is TableJoin => !!j?.timeColumn);
  const key = candidates.join("\n") + "\n" + JSON.stringify(timedJoins);
  const [times, setTimes] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    Promise.all([
      ...candidates.map((id) => getItems(id).then(itemTimes)),
      ...timedJoins.map((j) =>
        loadJoinTable(j)
          .then((t) => t.times)
          .catch(() => [] as string[]),
      ),
    ]).then((lists) => {
      if (!live) return;
      const all = new Set<string>();
      for (const t of lists) if (t.length > 1) t.forEach((x) => all.add(x));
      setTimes([...all].sort());
    });
    return () => {
      live = false;
    };
    // candidates is compared by value through key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, getItems]);
  if (times.length < 2) return null;
  return <TimeSlider {...props} times={times} start={start} />;
}
