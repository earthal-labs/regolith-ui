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
