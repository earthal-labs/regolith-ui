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
