import { SearchBox } from "../ui/SearchBox";
import { type ReactElement, type ReactNode } from "react";
import { agoLabel, datasetFacts, isListed } from "../catalog/discovery";
import { english, type Translate } from "../i18n/core";
import type { PortolanCollection } from "../catalog/types";
import { webMapOf } from "../catalog/webmap";
import { Chip } from "../ui/Chip";
import { useT } from "../i18n/I18n";

/*
 * The pieces both heroes share, the home page's full-screen band (HomePage) and the catalog's shorter one (CatalogHero),
 * so a search box, a tag or a number looks the same wherever it appears.
 */

export interface HeroSearchProps {
  /** The text in the search box. */
  value: string;
  /** Called on every keystroke. */
  onChange: (value: string) => void;
  /** Enter in the box. Leave out when the results follow the typing. */
  onSubmit?: (value: string) => void;
  /** Default "Search datasets, places, variables". */
  placeholder?: string;
  /** The box's accessible name. Default "Search datasets". */
  label?: string;
}

/** The big round search box on the dark band. */
export function HeroSearch({ value, onChange, onSubmit, placeholder: placeholderGiven, label: labelGiven }: HeroSearchProps): ReactElement {
  const t = useT();
  const placeholder = placeholderGiven ?? t("hero.placeholder");
  const label = labelGiven ?? t("catalog.search");
  return (
    <form
      className="rgl-hero__search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(value.trim());
      }}
    >
      <SearchBox variant="hero" label={label} value={value} placeholder={placeholder} onChange={onChange} />
    </form>
  );
}

export interface HeroTopicsProps {
  /** The topics to offer as chips. */
  topics: string[];
  /** Called with a topic when its chip is pressed. */
  onTopic: (topic: string) => void;
  /** Topics that are on (the catalog's filters). */
  selected?: string[];
}

/** Popular tags under the search, as pills. */
export function HeroTopics({ topics, onTopic, selected = [] }: HeroTopicsProps): ReactElement {
  const t = useT();
  return (
    <ul className="rgl-hero__topics" aria-label={t("hero.topics")}>
      {topics.map((t) => (
        <li key={t}>
          <Chip onClick={() => onTopic(t)} selected={selected.includes(t)}>
            {t}
          </Chip>
        </li>
      ))}
    </ul>
  );
}

export interface HeroStat {
  value: ReactNode;
  label: string;
  /** A word, not a number ("yesterday"): set a little smaller. */
  text?: boolean;
}

/** A few headline numbers: 6 datasets, 1 map, latest change yesterday. */
export function HeroStats({ stats }: { stats: HeroStat[] }): ReactElement {
  return (
    <dl className="rgl-hero__stats">
      {stats.map((s) => (
        <div key={s.label} className={s.text ? "rgl-hero__stat--text" : undefined}>
          <dt>{s.label}</dt>
          <dd>{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The numbers both heroes show, so Home and Datasets always agree: how many datasets, how many maps, and when anything
 * last changed ("yesterday"). Hidden collections are left out.
 */
export function catalogStats(collections: PortolanCollection[], t: Translate = english): HeroStat[] {
  const listed = collections.filter(isListed);
  const maps = listed.filter((c) => webMapOf(c)).length;
  const datasets = listed.length - maps;
  const newest = listed
    .map((c) => datasetFacts(c))
    .filter((f) => f.updated || f.created)
    .sort((a, b) => Date.parse(b.updated ?? b.created!) - Date.parse(a.updated ?? a.created!))[0];
  const fresh = newest ? agoLabel(newest.updated ?? newest.created, undefined, t) : undefined;
  return [
    { value: datasets, label: t("hero.datasets", { count: datasets }) },
    ...(maps ? [{ value: maps, label: t("hero.maps", { count: maps }) }] : []),
    ...(fresh ? [{ value: fresh, label: t("hero.latest"), text: true }] : []),
  ];
}

// ---- Contour backdrop ------------------------------------------------------------------------------------------

const W = 1440;
const H = 810;
const NX = 72;
const NY = 41;

/** A made-up terrain: a few hills and hollows plus long ridges, smooth enough to read as a topographic map. */
function height(x: number, y: number): number {
  const bumps: [number, number, number, number][] = [
    // x, y, radius, height
    [0.16, 0.18, 0.16, 1.1],
    [0.82, 0.72, 0.22, 1.35],
    [0.62, 0.22, 0.12, -0.7],
    [0.36, 0.86, 0.18, 0.8],
    [0.95, 0.12, 0.14, 0.6],
    [0.05, 0.75, 0.12, -0.5],
  ];
  let h = 0;
  for (const [bx, by, r, a] of bumps) {
    const dx = (x - bx) / r;
    const dy = ((y - by) * H) / W / r;
    h += a * Math.exp(-(dx * dx + dy * dy));
  }
  return h + 0.18 * Math.sin(x * 7.1 + y * 2.3) + 0.12 * Math.cos(x * 3.2 - y * 8.4 + 1.3);
}

type Pt = [number, number];

/** Marching squares over the terrain: one smoothed path per contour line, every fifth one marked as an index contour. */
function contours(levels: number): { d: string; index: boolean }[] {
  const g: number[][] = [];
  for (let j = 0; j < NY; j++) {
    const row: number[] = [];
    for (let i = 0; i < NX; i++) row.push(height(i / (NX - 1), j / (NY - 1)));
    g.push(row);
  }
  const flat = g.flat();
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const sx = W / (NX - 1);
  const sy = H / (NY - 1);
  const out: { d: string; index: boolean }[] = [];
  for (let l = 1; l <= levels; l++) {
    const v = lo + ((hi - lo) * l) / (levels + 1);
    const segs: [Pt, Pt][] = [];
    for (let j = 0; j < NY - 1; j++) {
      for (let i = 0; i < NX - 1; i++) {
        const a = g[j]![i]!;
        const b = g[j]![i + 1]!;
        const c = g[j + 1]![i + 1]!;
        const d = g[j + 1]![i]!;
        const edge = (p: number, q: number, x0: number, y0: number, x1: number, y1: number): Pt => {
          const t = (v - p) / (q - p);
          return [(x0 + (x1 - x0) * t) * sx, (y0 + (y1 - y0) * t) * sy];
        };
        const top = () => edge(a, b, i, j, i + 1, j);
        const right = () => edge(b, c, i + 1, j, i + 1, j + 1);
        const bottom = () => edge(d, c, i, j + 1, i + 1, j + 1);
        const left = () => edge(a, d, i, j, i, j + 1);
        const k = (a > v ? 8 : 0) | (b > v ? 4 : 0) | (c > v ? 2 : 0) | (d > v ? 1 : 0);
        switch (k) {
          case 1:
          case 14:
            segs.push([left(), bottom()]);
            break;
          case 2:
          case 13:
            segs.push([bottom(), right()]);
            break;
          case 3:
          case 12:
            segs.push([left(), right()]);
            break;
          case 4:
          case 11:
            segs.push([top(), right()]);
            break;
          case 6:
          case 9:
            segs.push([top(), bottom()]);
            break;
          case 7:
          case 8:
            segs.push([left(), top()]);
            break;
          case 5:
            segs.push([left(), top()], [bottom(), right()]);
            break;
          case 10:
            segs.push([left(), bottom()], [top(), right()]);
            break;
        }
      }
    }
    out.push({ d: joinAndSmooth(segs), index: l % 5 === 0 });
  }
  return out;
}

/** Joins the cell segments into lines and draws each through the midpoints of its steps, so it curves instead of zig-zagging. */
function joinAndSmooth(segs: [Pt, Pt][]): string {
  const key = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  const ends = new Map<string, number[]>();
  segs.forEach(([p, q], n) => {
    for (const e of [key(p), key(q)]) ends.set(e, [...(ends.get(e) ?? []), n]);
  });
  const used = new Set<number>();
  const lines: Pt[][] = [];
  for (let n = 0; n < segs.length; n++) {
    if (used.has(n)) continue;
    used.add(n);
    const line: Pt[] = [segs[n]![0], segs[n]![1]];
    // Grow the line from both ends until it closes or reaches the edge.
    for (const forward of [true, false]) {
      for (;;) {
        const tip = forward ? line[line.length - 1]! : line[0]!;
        const next = (ends.get(key(tip)) ?? []).find((m) => !used.has(m));
        if (next === undefined) break;
        used.add(next);
        const [p, q] = segs[next]!;
        const far = key(p) === key(tip) ? q : p;
        if (forward) line.push(far);
        else line.unshift(far);
      }
    }
    if (line.length > 3) lines.push(line);
  }
  const f = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  return lines
    .map((pts) => {
      let d = `M${f(pts[0]!)}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const mid: Pt = [(pts[i]![0] + pts[i + 1]![0]) / 2, (pts[i]![1] + pts[i + 1]![1]) / 2];
        d += `Q${f(pts[i]!)} ${f(mid)}`;
      }
      return `${d}L${f(pts[pts.length - 1]!)}`;
    })
    .join("");
}

let cached: { d: string; index: boolean }[] | null = null;

/**
 * The bands' decoration: contour lines of a made-up terrain, like a topographic map, every fifth line a little
 * stronger. Drawn once and shared; hidden from assistive technology and dropped in forced-colours mode.
 */
export function HeroBackdrop(): ReactElement {
  cached ??= contours(19);
  return (
    <svg className="rgl-hero__contours" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {cached.map((c, i) => (
        <path key={i} d={c.d} className={c.index ? "rgl-hero__contour--index" : undefined} />
      ))}
    </svg>
  );
}
