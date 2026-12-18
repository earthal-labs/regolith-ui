import type { PortolanItem } from "./types";

/**
 * One canonical form for every time that enters the library (STAC datetimes, table columns, URL state, props): a UTC
 * ISO string with milliseconds, as `Date#toISOString` writes it. Accepts Date; epoch numbers or bigints in seconds,
 * milliseconds, microseconds or nanoseconds (told apart by size); and ISO 8601 strings with or without milliseconds,
 * seconds, offset or separators ("2026-12-09", "2026-12-09T14", "2026-12-09T14:00:00+00:00", "20261209T1400Z").
 * A string without an offset is read as UTC, never as the viewer's local time. Returns null for anything else.
 *
 * Times are compared as these strings throughout, so two spellings of one instant always match.
 */
export function toInstant(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "bigint" || typeof value === "number") {
    const n = typeof value === "bigint" ? Number(value) : value;
    if (!Number.isFinite(n)) return null;
    const abs = Math.abs(n);
    // Seconds until 5138 CE are < 1e11; ms < 1e14; µs < 1e17; anything larger is ns.
    const ms = abs < 1e11 ? n * 1000 : abs < 1e14 ? n : abs < 1e17 ? n / 1000 : n / 1e6;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  // Basic (no separators) ISO 8601: 20261209, 20261209T14, 20261209T1400, 20261209T140000Z.
  const basic = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})?(\d{2})?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(text);
  const extended = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::(\d{2}))?(?::(\d{2})(\.\d+)?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(text);
  const m = extended ?? basic;
  if (!m) {
    if (/^-?\d+(\.\d+)?$/.test(text)) return toInstant(Number(text));
    return null;
  }
  const [, y, mo, d, h = "00", mi = "00", sec = "00"] = m;
  const frac = extended ? (m[7] ?? "") : "";
  const zone = (extended ? m[8] : m[7]) ?? "Z";
  const offset = /^z$/i.test(zone) ? "Z" : zone.length === 3 ? `${zone}:00` : zone.includes(":") ? zone : `${zone.slice(0, 3)}:${zone.slice(3)}`;
  const parsed = new Date(`${y}-${mo}-${d}T${h}:${mi}:${sec}${frac.slice(0, 4)}${offset}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** Milliseconds since the epoch for any spelling `toInstant` accepts (NaN for anything else). */
export function instantMs(value: unknown): number {
  const t = toInstant(value);
  return t === null ? NaN : Date.parse(t);
}

/** Distinct canonical times from a list in any accepted spelling, sorted; unreadable entries are dropped. */
export function canonicalTimes(times: unknown[]): string[] {
  return [...new Set(times.map(toInstant).filter((t): t is string => t !== null))].sort();
}

/** Distinct item start times, sorted, as ISO strings. */
export function itemTimes(items: PortolanItem[]): string[] {
  const times = new Set<string>();
  for (const item of items) {
    const t = toInstant(item.start);
    if (t) times.add(t);
  }
  return [...times].sort();
}

/** Items whose time range contains `time` (inclusive). Items without a time always match. */
export function itemsAt(items: PortolanItem[], time: string | null | undefined): PortolanItem[] {
  if (!time) return items;
  const t = instantMs(time);
  return items.filter((item) => {
    if (!item.start) return true;
    const start = instantMs(item.start);
    const end = item.end ? instantMs(item.end) : start;
    return t >= start && t <= end;
  });
}

/**
 * The step a table or layer should show at `time`: for daily steps (dates, stored as midnight UTC) the calendar day
 * that contains `time` where the viewer is (`timeZone`, default the viewer's own, as the slider labels), so 7 PM on
 * Dec 8 in Texas shows Dec 8's numbers; otherwise the nearest step.
 */
export function stepIndexAt(times: string[], time: string | null | undefined, timeZone?: string): number {
  if (!time || times.length === 0 || timeScale(times) !== "date") return nearestIndex(times, time);
  const day = ymd(new Date(instantMs(time)), timeZone);
  let found = -1;
  times.forEach((candidate, i) => {
    if (toInstant(candidate)!.slice(0, 10) <= day) found = i;
  });
  return found < 0 ? 0 : found;
}

/** Each step's position along a time-proportional track, 0 (first) to 1 (last). */
export function timePositions(times: string[]): number[] {
  if (times.length < 2) return times.map(() => 0);
  const ms = times.map(instantMs);
  const span = ms[ms.length - 1]! - ms[0]! || 1;
  return ms.map((t) => (t - ms[0]!) / span);
}

/**
 * Merge several collections' step lists into one slider list. Daily lists (dates) are left out when any list has
 * finer steps: a date is a whole calendar day, not an instant, so mixing it in would add a step at midnight UTC
 * (the evening before, in the Americas) and uneven gaps. Daily layers follow the day of the hourly step instead
 * (`stepIndexAt`). Lists with fewer than two steps don't make a slider and are ignored.
 */
export function mergeTimeLists(lists: string[][]): string[] {
  const usable = lists.map(canonicalTimes).filter((l) => l.length > 1);
  const fine = usable.filter((l) => timeScale(l) === "hour");
  const all = new Set<string>();
  for (const l of fine.length ? fine : usable) l.forEach((t) => all.add(t));
  return [...all].sort();
}

/** Index of the time closest to `time` in a sorted list. */
export function nearestIndex(times: string[], time: string | null | undefined): number {
  if (!time || times.length === 0) return 0;
  const t = instantMs(time);
  let best = 0;
  let bestDiff = Infinity;
  times.forEach((candidate, i) => {
    const diff = Math.abs(instantMs(candidate) - t);
    if (diff < bestDiff) {
      best = i;
      bestDiff = diff;
    }
  });
  return best;
}

/** A readable label for an ISO time: date only at midnight UTC, otherwise date and hour in UTC. */
export function formatTime(iso: string, locale?: string): string {
  const d = new Date(instantMs(iso));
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
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(instantMs(iso)));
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
  return instantMs(item.end) - instantMs(item.start) >= PERIOD_MS[period] - 1000;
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
  return times.every((t) => toInstant(t)?.endsWith("T00:00:00.000Z")) ? "date" : "hour";
}

export interface ShortTimeOptions {
  /** Default: "hour" unless the time is midnight UTC. Pass `timeScale(times)` so a whole list labels alike. */
  scale?: TimeScale;
  /** IANA zone for hourly steps. Default: the viewer's own. Dates (daily data) are always read as calendar dates. */
  timeZone?: string;
  /** Add the month ("Wed Dec 10"), for lists that span more than a month. Default false. */
  withMonth?: boolean;
  /** Used to decide whether to show the year. Default: now. */
  now?: Date;
  locale?: string;
}

function ymd(date: Date, timeZone?: string): string {
  // en-CA formats as YYYY-MM-DD.
  return date.toLocaleDateString("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
}

/** The calendar day a step falls on (YYYY-MM-DD): UTC for daily data, else in the given zone. */
export function stepDay(iso: string, options: ShortTimeOptions = {}): string {
  const scale = options.scale ?? timeScale([iso]);
  return ymd(new Date(instantMs(iso)), scale === "date" ? "UTC" : options.timeZone);
}

const isEnglish = (locale: string | undefined): boolean => !locale || /^en\b/i.test(locale);

/**
 * The day part of a label, always in one form: weekday and day of the month ("Wed 10"), with the month when asked
 * ("Wed Dec 10") and the year when it isn't this year ("Thu Mar 4, 1999"). Other languages keep the same parts in
 * their own order ("Mi., 10. Dez.", "12月10日(水)").
 */
export function shortDay(iso: string, options: ShortTimeOptions = {}): string {
  const key = stepDay(iso, options);
  const at = new Date(key + "T12:00:00Z");
  const thisYear = ymd(options.now ?? new Date()).slice(0, 4);
  const withYear = key.slice(0, 4) !== thisYear;
  if (!isEnglish(options.locale)) {
    const parts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", ...(options.withMonth || withYear ? { month: "short" } : {}) };
    return at.toLocaleDateString(options.locale, { timeZone: "UTC", ...parts, ...(withYear ? { year: "numeric" } : {}) });
  }
  const part = (o: Intl.DateTimeFormatOptions) => at.toLocaleDateString(options.locale ?? "en-US", { timeZone: "UTC", ...o });
  const month = options.withMonth || withYear ? `${part({ month: "short" })} ` : "";
  return `${part({ weekday: "short" })} ${month}${part({ day: "numeric" })}${withYear ? `, ${key.slice(0, 4)}` : ""}`;
}

/** The hour part of a label: "3 PM", or "3:30 PM" off the hour. A language that writes a bare number for the hour gets "15:00". */
export function shortHour(iso: string, options: ShortTimeOptions = {}): string {
  const d = new Date(instantMs(iso));
  const onHour = d.getUTCMinutes() === 0;
  const format = (minutes: boolean) =>
    d.toLocaleTimeString(options.locale ?? "en-US", { timeZone: options.timeZone, hour: "numeric", ...(minutes ? { minute: "2-digit" } : {}) });
  const hour = format(!onHour);
  return /^\d+$/.test(hour) ? format(true) : hour;
}

/** A step's label in one consistent form: "Wed 10" for daily data, "Wed 10, 3 PM" for hours. */
export function shortTime(iso: string, options: ShortTimeOptions = {}): string {
  const scale = options.scale ?? timeScale([iso]);
  const day = shortDay(iso, { ...options, scale });
  // Chinese, Japanese and Korean put no comma between a date and its time; Arabic, Persian and Urdu have their own comma.
  const locale = options.locale ?? "";
  const between = /^(zh|ja|ko)\b/i.test(locale) ? " " : /^(ar|fa|ur)\b/i.test(locale) ? "\u060c " : ", ";
  return scale === "date" ? day : `${day}${between}${shortHour(iso, options)}`;
}

/** Whether a list of steps spans more than about a month, so day labels need the month. */
export function needsMonth(times: string[]): boolean {
  return times.length > 1 && instantMs(times[times.length - 1]!) - instantMs(times[0]!) > 27 * 86_400_000;
}

/** A label under the slider: `from`..`to` is the stretch of steps it names (one step, or a day of hours). */
export interface TimeTick {
  label: string;
  /** First and last step index it covers. */
  from: number;
  to: number;
}

/**
 * Candidate labels for a list of steps, all in the same form: one per day (covering that day's hours) for hourly
 * steps over several days, one per hour within a single day, else one per step. A slider picks the ones that fit.
 */
export function timeTicks(times: string[], options: ShortTimeOptions = {}): TimeTick[] {
  if (times.length === 0) return [];
  const scale = options.scale ?? timeScale(times);
  const opts = { ...options, scale, withMonth: options.withMonth ?? needsMonth(times) };
  if (scale === "hour") {
    const days: TimeTick[] = [];
    let last = "";
    times.forEach((t, i) => {
      const key = stepDay(t, opts);
      if (key !== last) days.push({ label: shortDay(t, opts), from: i, to: i });
      else days[days.length - 1]!.to = i;
      last = key;
    });
    if (days.length > 1) return days;
    return times.map((t, i) => ({ label: shortHour(t, opts), from: i, to: i }));
  }
  return times.map((t, i) => ({ label: shortDay(t, opts), from: i, to: i }));
}

/** A label's length in Latin letters: Chinese, Japanese and Korean characters are about twice as wide. */
function labelUnits(label: string): number {
  let units = 0;
  for (const ch of label) units += /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/.test(ch) ? 1.9 : 1;
  return units;
}

/**
 * Pick ticks that fit a slider `width` pixels wide without overlapping, centring each on the stretch it covers.
 * Labels keep an even rhythm: every tick if they fit, else every 2nd, 3rd... whole stretch. A partial first or last
 * stretch (shorter than its label) is labelled only when there is room beside that rhythm. Returns left edges in percent.
 *
 * `steps` is the number of evenly spaced steps, or each step's position along the track (0 to 1), for a slider laid out
 * by time so a day is the same width whether it has 24 steps or 4.
 */
export function fitTicks(ticks: TimeTick[], steps: number | number[], width: number, charWidth = 6.5, gap = 12): (TimeTick & { at: number })[] {
  if (ticks.length === 0 || width <= 0) return [];
  const count = typeof steps === "number" ? steps : steps.length;
  const last = Math.max(1, count - 1);
  const pos = (i: number) => (typeof steps === "number" ? i / last : (steps[Math.max(0, Math.min(count - 1, i))] ?? 0));
  const px = (i: number) => pos(i) * width;
  // A stretch (a day of hours) runs from its first step to the next stretch's first step; the last one ends at its last.
  const placed = ticks.map((t) => {
    const point = t.from === t.to;
    const start = px(t.from);
    const end = point ? start : t.to >= count - 1 ? px(t.to) : px(t.to + 1);
    const w = Math.min(width, labelUnits(t.label) * charWidth);
    const centre = point ? px(t.from) : (start + end) / 2;
    const left = Math.max(0, Math.min(width - w, centre - w / 2));
    return { tick: t, left, right: left + w, point, span: end - start, partial: false, centre };
  });
  // A partial stretch (the first or last day, with only a few hours) is clearly shorter than a typical one.
  const spans = placed
    .filter((p) => !p.point)
    .map((p) => p.span)
    .sort((a, b) => a - b);
  const typical = spans[Math.floor(spans.length / 2)] ?? 0;
  for (const p of placed) p.partial = !p.point && p.span < typical * 0.6;
  type Placed = (typeof placed)[number];
  const fits = (list: Placed[]) => list.every((p, i) => i === 0 || p.left >= list[i - 1]!.right + gap);
  const whole = placed.filter((p) => !p.partial);
  let chosen: Placed[] = [];
  let stride = 1;
  for (; stride <= Math.max(1, whole.length); stride++) {
    const pick = whole.filter((_, i) => i % stride === 0);
    if (fits(pick)) {
      chosen = pick;
      break;
    }
  }
  if (chosen.length === 0 && whole.length) chosen = [whole[0]!];
  // A label pushed in from the track's edge reads as an uneven gap; drop it when the shift is a third of the rhythm.
  const drawn = (p: Placed) => (p.left + p.right) / 2;
  if (chosen.length > 2) {
    const spacing = chosen[1]!.centre - chosen[0]!.centre;
    const lastOne = chosen[chosen.length - 1]!;
    if (Math.abs(drawn(lastOne) - lastOne.centre) > spacing / 3) chosen = chosen.slice(0, -1);
    if (Math.abs(drawn(chosen[0]!) - chosen[0]!.centre) > spacing / 3) chosen = chosen.slice(1);
  }
  // Partial edges (a first or last day with only a few hours) are labelled only when every day is, so the rhythm holds.
  if (stride === 1) {
    const first = placed[0]!;
    if (first.partial && fits([first, ...chosen])) chosen = [first, ...chosen];
    const end = placed[placed.length - 1]!;
    if (end.partial && end !== first && fits([...chosen, end])) chosen = [...chosen, end];
  }
  return chosen.map((p) => ({ label: p.tick.label, from: p.tick.from, to: p.tick.to, at: (p.left / width) * 100 }));
}
