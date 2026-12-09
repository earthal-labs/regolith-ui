import type { PortolanItem } from "./types";

/** Distinct item start times, sorted, as ISO strings. */
export function itemTimes(items: PortolanItem[]): string[] {
  const times = new Set<string>();
  for (const item of items) if (item.start) times.add(new Date(item.start).toISOString());
  return [...times].sort();
}

/** Items whose time range contains `time` (inclusive). Items without a time always match. */
export function itemsAt(items: PortolanItem[], time: string | null | undefined): PortolanItem[] {
  if (!time) return items;
  const t = Date.parse(time);
  return items.filter((item) => {
    if (!item.start) return true;
    const start = Date.parse(item.start);
    const end = item.end ? Date.parse(item.end) : start;
    return t >= start && t <= end;
  });
}

/**
 * The step a table or layer should show at `time`: for daily steps (midnight UTC) the day that contains it, so an hourly
 * slider shows the right day; otherwise the nearest step.
 */
export function stepIndexAt(times: string[], time: string | null | undefined): number {
  if (!time || times.length === 0 || timeScale(times) !== "date") return nearestIndex(times, time);
  const t = Date.parse(time);
  let found = -1;
  times.forEach((candidate, i) => {
    if (Date.parse(candidate) <= t) found = i;
  });
  return found < 0 ? 0 : found;
}

/** Index of the time closest to `time` in a sorted list. */
export function nearestIndex(times: string[], time: string | null | undefined): number {
  if (!time || times.length === 0) return 0;
  const t = Date.parse(time);
  let best = 0;
  let bestDiff = Infinity;
  times.forEach((candidate, i) => {
    const diff = Math.abs(Date.parse(candidate) - t);
    if (diff < bestDiff) {
      best = i;
      bestDiff = diff;
    }
  });
  return best;
}

/** A readable label for an ISO time: date only at midnight UTC, otherwise date and hour in UTC. */
export function formatTime(iso: string, locale?: string): string {
  const d = new Date(iso);
  const midnight = d.getUTCHours() === 0 && d.getUTCMinutes() === 0;
  return d.toLocaleString(locale, {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(midnight ? {} : { hour: "2-digit", minute: "2-digit", timeZoneName: "short" }),
  });
}

export type TimePeriod = "day" | "month" | "year";

/** The key of the period a time falls in, e.g. "2026-12-08" for a day, in the given IANA time zone (default UTC). */
export function periodKey(iso: string, period: TimePeriod, timeZone = "UTC"): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return period === "year" ? get("year") : period === "month" ? `${get("year")}-${get("month")}` : `${get("year")}-${get("month")}-${get("day")}`;
}

/** Group sorted times by period, keeping order: [periodKey, times][]. */
export function groupTimes(times: string[], period: TimePeriod, timeZone = "UTC"): [string, string[]][] {
  const groups = new Map<string, string[]>();
  for (const t of times) {
    const k = periodKey(t, period, timeZone);
    let list = groups.get(k);
    if (!list) groups.set(k, (list = []));
    list.push(t);
  }
  return [...groups];
}

const PERIOD_MS: Record<TimePeriod, number> = { day: 86_400_000, month: 28 * 86_400_000, year: 365 * 86_400_000 };

/** Whether an item summarises a whole period (its time range is at least that long), e.g. a daily high. */
export function isSummaryItem(item: PortolanItem, period: TimePeriod): boolean {
  if (!item.start || !item.end) return false;
  return Date.parse(item.end) - Date.parse(item.start) >= PERIOD_MS[period] - 1000;
}

/** The summary item for the period that contains `time`, if there is one. */
export function summaryItemAt(items: PortolanItem[], time: string, period: TimePeriod, timeZone = "UTC"): PortolanItem | undefined {
  const key = periodKey(time, period, timeZone);
  return items.find((i) => isSummaryItem(i, period) && periodKey(i.start!, period, timeZone) === key);
}

/** The items to step through: those finer than `period` when there are at least two such times, else all of them. */
export function stepItems(items: PortolanItem[], period: TimePeriod): PortolanItem[] {
  const fine = items.filter((i) => !isSummaryItem(i, period));
  return itemTimes(fine).length > 1 ? fine : items;
}

/** Daily data ("date": every step is midnight UTC) or finer steps ("hour"). */
export type TimeScale = "date" | "hour";

export function timeScale(times: string[]): TimeScale {
  return times.every((t) => /T00:00(:00(\.0+)?)?(Z|[+-]00:?00)?$/.test(t) || /^\d{4}-\d{2}-\d{2}$/.test(t)) ? "date" : "hour";
}

export interface ShortTimeOptions {
  /** Default: "hour" unless the time is midnight UTC. Pass `timeScale(times)` so a whole list labels alike. */
  scale?: TimeScale;
  /** IANA zone for hourly steps. Default: the viewer's own. Dates (daily data) are always read as calendar dates. */
  timeZone?: string;
  /** What "Today" means. Default: now. */
  now?: Date;
  locale?: string;
}

function ymd(date: Date, timeZone?: string): string {
  // en-CA formats as YYYY-MM-DD.
  return date.toLocaleDateString("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
}

const DAY = 86_400_000;

/** The day part of a short label: "Today", "Tomorrow", "Yesterday", "Tue" within a week, else "Dec 15". */
export function shortDay(iso: string, options: ShortTimeOptions = {}): string {
  const scale = options.scale ?? timeScale([iso]);
  const zone = scale === "date" ? "UTC" : options.timeZone;
  const key = ymd(new Date(iso), zone);
  const today = ymd(options.now ?? new Date(), scale === "date" ? undefined : options.timeZone);
  const diff = Math.round((Date.parse(key + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  const at = new Date(key + "T12:00:00Z");
  if (Math.abs(diff) < 7) return at.toLocaleDateString(options.locale, { timeZone: "UTC", weekday: "short" });
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return at.toLocaleDateString(options.locale, { timeZone: "UTC", month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

/** The hour part of a short label: "3 PM", or "3:30 PM" off the hour. */
export function shortHour(iso: string, options: ShortTimeOptions = {}): string {
  const d = new Date(iso);
  const onHour = d.getUTCMinutes() === 0;
  return d.toLocaleTimeString(options.locale, { timeZone: options.timeZone, hour: "numeric", ...(onHour ? {} : { minute: "2-digit" }) });
}

/** A short, readable label for a step: "Today", "Tue", "Dec 15" for daily data; "Today 3 PM", "Tue 9 AM" for hours. */
export function shortTime(iso: string, options: ShortTimeOptions = {}): string {
  const scale = options.scale ?? timeScale([iso]);
  const day = shortDay(iso, { ...options, scale });
  return scale === "date" ? day : `${day} ${shortHour(iso, options)}`;
}

/** Up to `max` labelled ticks for a list of steps: one per day for hourly steps over several days, else evenly spread. */
export function timeTicks(times: string[], options: ShortTimeOptions = {}, max = 7): { index: number; label: string }[] {
  if (times.length === 0) return [];
  const scale = options.scale ?? timeScale(times);
  const opts = { ...options, scale };
  let picks: number[];
  let label: (iso: string) => string;
  if (scale === "hour") {
    const starts: number[] = [];
    let last = "";
    times.forEach((t, i) => {
      const key = ymd(new Date(t), options.timeZone);
      if (key !== last) starts.push(i);
      last = key;
    });
    if (starts.length > 1) {
      picks = starts;
      label = (t) => shortDay(t, opts);
    } else {
      picks = times.map((_, i) => i);
      label = (t) => shortHour(t, opts);
    }
  } else {
    picks = times.map((_, i) => i);
    label = (t) => shortDay(t, opts);
  }
  if (picks.length > max) {
    const every = Math.ceil(picks.length / max);
    picks = picks.filter((_, i) => i % every === 0);
  }
  return picks.map((index) => ({ index, label: label(times[index]!) }));
}
