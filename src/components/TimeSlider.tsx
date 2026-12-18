import { PanelBox } from "../layout/Panel";
import { PlayButton } from "../ui/PlayButton";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { prefersReducedMotion } from "../ui/media";
import { loadJoinTable, type TableJoin } from "../catalog/table";
import {
  canonicalTimes,
  fitTicks,
  itemTimes,
  mergeTimeLists,
  nearestIndex,
  timePositions,
  needsMonth,
  shortTime,
  timeScale,
  timeTicks,
  type TimeTick,
} from "../catalog/time";
import { animationOf, inZoomRange, zoomRange } from "../catalog/zoom";
import { useItems, usePortolan } from "../context/PortolanContext";
import { useI18n } from "../i18n/I18n";

export interface TimeSliderProps {
  /** Take the steps from this collection's items (their `datetime` or `start_datetime`). */
  collectionId?: string;
  /** Or pass the steps yourself, as ISO strings. Takes precedence over `collectionId`. */
  times?: string[];
  /** Accessible name of the slider (not shown). Default "Time". */
  label?: string;
  /** Milliseconds per step while playing. Default 700. */
  interval?: number;
  /**
   * Format a time for display. Default: short labels ("Today", "Tue", "Dec 15" for daily data; "Today 3 PM" for
   * hours), hours in `timeZone`.
   */
  format?: (iso: string) => string;
  /** IANA zone for hourly labels. Default: the viewer's own. Daily data is always shown as calendar dates. */
  timeZone?: string;
  /** Called with each new time (the provider's `time` is updated too). */
  onChange?: (iso: string) => void;
  /** Where to start when the shared time isn't one of the steps: the first step (default) or the latest. */
  start?: "first" | "latest";
  /** Start playing (looping) as soon as there are steps, unless the viewer prefers reduced motion. */
  autoplay?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * Labels under a time slider, thinned to what fits its width so they never overlap; the one covering the current step
 * is emphasised.
 */
export function TimeTicks({ ticks, steps, current }: { ticks: TimeTick[]; steps: number | number[]; current: number }): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Before the first measurement (and in tests), assume a phone-width slider.
  const shown = fitTicks(ticks, steps, width || 280);
  return (
    <div ref={ref} className="rgl-time__ticks" aria-hidden="true">
      {shown.map((t) => (
        <span key={t.from} className="rgl-time__tick" data-current={(current >= t.from && current <= t.to) || undefined} style={{ left: `${t.at}%` }}>
          {t.label}
        </span>
      ))}
    </div>
  );
}

/**
 * A compact time control: a play button and a slider with short day or hour labels under it. Shares the current time
 * through the provider; arrow keys step, Home and End jump to the ends.
 */
export function TimeSlider({
  collectionId,
  times: given,
  label: labelGiven,
  interval = 700,
  format: formatProp,
  timeZone,
  onChange,
  start = "first",
  autoplay = false,
  className,
}: TimeSliderProps): ReactElement {
  const { time, setTime, playing, setPlaying, setPlayInterval } = usePortolan();
  const { t, locale } = useI18n();
  const label = labelGiven ?? t("time.label");
  const { items, loading } = useItems(given ? undefined : collectionId);
  const times = useMemo(() => (given ? canonicalTimes(given) : itemTimes(items)), [given, items]);
  const id = useId();
  const index = nearestIndex(times, time);
  const current = times[index];
  const scale = useMemo(() => timeScale(times), [times]);
  const withMonth = needsMonth(times);
  const format = formatProp ?? ((iso: string) => shortTime(iso, { scale, timeZone, withMonth, locale }));
  const ticks = useMemo(() => timeTicks(times, { scale, timeZone, withMonth, locale }), [times, scale, timeZone, withMonth, locale]);

  // Snap the shared time onto a step once steps are known: the nearest one, or the start when there is no time yet.
  useEffect(() => {
    if (times.length === 0 || (time && times.includes(time))) return;
    setTime(!time && start === "latest" ? times[times.length - 1]! : times[nearestIndex(times, time)]!, { keepPlaying: true });
  }, [times, time, setTime, start]);

  // Start playing when autoplay turns on (once there are steps), not again whenever the steps change: a pause
  // someone chose survives layers being switched on and off.
  const autoplayed = useRef(false);
  const canPlay = times.length > 1;
  useEffect(() => {
    if (!autoplay) {
      autoplayed.current = false;
      return;
    }
    if (autoplayed.current || !canPlay) return;
    autoplayed.current = true;
    if (!prefersReducedMotion()) setPlaying(true);
  }, [autoplay, canPlay, setPlaying]);
  // Stop playing when this slider goes away.
  useEffect(() => () => setPlaying(false), [setPlaying]);

  useEffect(() => {
    setPlayInterval(interval);
    if (!playing || times.length < 2) return;
    const handle = setInterval(() => {
      const next = times[(nearestIndex(times, time) + 1) % times.length]!;
      setTime(next, { keepPlaying: true });
      onChange?.(next);
    }, interval);
    return () => clearInterval(handle);
  }, [playing, times, time, interval, setTime, onChange, setPlayInterval]);

  const go = (i: number) => {
    const next = times[Math.max(0, Math.min(times.length - 1, i))];
    if (next) {
      setTime(next);
      onChange?.(next);
    }
  };

  const classes = ["rgl-time", className].filter(Boolean).join(" ");
  if (loading) {
    return (
      <PanelBox className={classes} aria-busy="true">
        <p className="rgl-muted" role="status">
          {t("time.loading")}
        </p>
      </PanelBox>
    );
  }
  if (times.length === 0) {
    return (
      <PanelBox className={classes}>
        <p className="rgl-muted">{t("time.none")}</p>
      </PanelBox>
    );
  }

  if (times.length === 1) {
    // One date: nothing to step through, so show it plainly.
    return (
      <PanelBox className={classes}>
        <span className="rgl-time__value">{format(times[0]!)}</span>
      </PanelBox>
    );
  }

  // The track is laid out by time, not by step, so a day is as wide with four steps as with twenty-four. The range
  // input runs 0 to 1000 along it; a drag snaps to the nearest step, and keys move a whole step.
  const SCALE = 1000;
  const positions = timePositions(times);
  const at = (i: number) => (positions[i] ?? 0) * 100;
  const nearestStep = (value: number) => {
    let best = 0;
    positions.forEach((p, i) => {
      if (Math.abs(p * SCALE - value) < Math.abs(positions[best]! * SCALE - value)) best = i;
    });
    return best;
  };
  const keys: Record<string, (i: number) => number> = {
    ArrowRight: (i) => i + 1,
    ArrowUp: (i) => i + 1,
    ArrowLeft: (i) => i - 1,
    ArrowDown: (i) => i - 1,
    PageUp: (i) => i + 10,
    PageDown: (i) => i - 10,
    Home: () => 0,
    End: () => times.length - 1,
  };
  return (
    <PanelBox className={classes} data-playing={playing || undefined}>
      <PlayButton playing={playing} onToggle={() => setPlaying(!playing)} />
      <div className="rgl-time__track" style={{ "--rgl-time-at": `${at(index)}%` } as CSSProperties}>
        <output htmlFor={id} className="rgl-time__value" aria-live={playing ? "off" : "polite"}>
          {current ? format(current) : ""}
        </output>
        {/* base-components: the time track is this component's own control (ticks, playback); PeriodTimeSlider shares its styles. */}
        <input
          id={id}
          className="rgl-time__range"
          type="range"
          min={0}
          max={SCALE}
          step={1}
          value={Math.round((positions[index] ?? 0) * SCALE)}
          aria-label={label}
          aria-valuetext={current ? format(current) : undefined}
          onChange={(e) => go(nearestStep(Number(e.target.value)))}
          onKeyDown={(e) => {
            const move = keys[e.key];
            if (!move) return;
            e.preventDefault();
            go(move(index));
          }}
        />
        <TimeTicks ticks={ticks} steps={positions} current={index} />
      </div>
    </PanelBox>
  );
}

export interface CatalogTimeSliderProps extends Omit<TimeSliderProps, "collectionId" | "times"> {
  /** Collections to take dates from. Default the visible ones. */
  collectionIds?: string[];
}

/** The map's zoom, kept in step as it changes. */
function useMapZoom(map: MapLibreMap | null, enabled: boolean): number | null {
  const [zoom, setZoom] = useState<number | null>(null);
  useEffect(() => {
    if (!map || !enabled) return;
    const update = () => setZoom(map.getZoom());
    update();
    map.on("zoomend", update);
    return () => {
      map.off("zoomend", update);
    };
  }, [map, enabled]);
  return zoom;
}

/**
 * A time slider that appears only when it has something to do: over the dates of the visible collections that are
 * time series (two or more distinct item dates, or a timed table join), merged into one list. Starts at the latest date by default.
 *
 * When a visible collection is marked `regolith:animate` and the map is inside its `regolith:zoom` range, the slider
 * plays on its own at that collection's speed (not with reduced motion), like a weather radar loop.
 */
export function CatalogTimeSlider({ collectionIds, start = "latest", ...props }: CatalogTimeSliderProps): ReactElement | null {
  const { visible, getCollection, getItems, joins, map } = usePortolan();
  const ids = collectionIds ?? visible;
  const animatable = ids.map((id) => getCollection(id)).filter((c) => c && animationOf(c));
  const zoom = useMapZoom(map, animatable.length > 0);
  const animated = animatable.find((c) => zoom === null || inZoomRange(zoom, zoomRange(c)));
  const animation = animated ? animationOf(animated) : undefined;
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
      if (live) setTimes(mergeTimeLists(lists));
    });
    return () => {
      live = false;
    };
    // candidates is compared by value through key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, getItems]);
  if (times.length < 2) return null;
  return <TimeSlider {...props} times={times} start={start} autoplay={props.autoplay ?? !!animation} interval={props.interval ?? animation?.interval} />;
}
