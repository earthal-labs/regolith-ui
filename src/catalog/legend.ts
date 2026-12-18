import type { LayerSpecification } from "maplibre-gl";
import type { ClassificationClass } from "./types";
import { english, type Translate } from "../i18n/core";

export type LegendSymbol = "fill" | "line" | "circle" | "raster";

export interface LegendEntry {
  label: string;
  color: string;
}

export interface LegendSection {
  /** What the colours mean: the layer's title, or the property it is coloured by. */
  title?: string;
  /** Attribute the colour depends on, when there is one. */
  property?: string;
  kind: "single" | "categories" | "classes" | "ramp";
  symbol: LegendSymbol;
  entries: LegendEntry[];
  /** Entries left out because the legend was capped. */
  more: number;
}

const COLOR_PROP: Partial<Record<LayerSpecification["type"], string>> = {
  fill: "fill-color",
  line: "line-color",
  circle: "circle-color",
  "fill-extrusion": "fill-extrusion-color",
  heatmap: "heatmap-color",
};

const SYMBOL: Partial<Record<LayerSpecification["type"], LegendSymbol>> = {
  fill: "fill",
  "fill-extrusion": "fill",
  line: "line",
  circle: "circle",
};

export function formatNumber(value: unknown): string {
  if (typeof value !== "number") return String(value);
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${+(value / 1e9).toPrecision(3)}B`;
  if (abs >= 1e6) return `${+(value / 1e6).toPrecision(3)}M`;
  if (abs >= 1e4) return `${+(value / 1e3).toPrecision(3)}k`;
  return String(+value.toPrecision(4));
}

/** Columns whose numbers are labels, not amounts: ids, codes and years read wrong with thousands separators ("2,023"). */
const LABEL_NUMBER =
  /(^|[_\s-])(id|fid|gid|oid|objectid|code|fips|geoid|zip|zipcode|postcode|year|yr|rank)$|(?<=[a-z])(Id|ID|Code|FIPS|Year)$|^(fid|gid|ogc_fid|objectid|geoid|fips|year)$/i;

/** Whether a column's numbers are labels (ids, codes, years) rather than amounts. */
export function isLabelNumberColumn(column: string | undefined): boolean {
  return !!column && LABEL_NUMBER.test(column);
}

/**
 * One attribute value as text for a table cell or a feature's details: exact where `formatNumber` abbreviates (a table
 * shows 12,345.68, not 12.3k), ids, codes and years without thousands separators, dates as dates, empty values as a dash.
 */
export function formatValue(value: unknown, column?: string, t: Translate = english): string {
  if (value === null || value === undefined || value === "") return "\u2014";
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return String(value);
    if (isLabelNumberColumn(column) && Number.isInteger(value)) return String(value);
    if (Number.isInteger(value)) return value.toLocaleString(t.locale);
    const abs = Math.abs(value);
    return abs !== 0 && abs < 0.01 ? String(+value.toPrecision(3)) : value.toLocaleString(t.locale, { maximumFractionDigits: abs < 1 ? 4 : 2 });
  }
  if (typeof value === "boolean") return value ? t("ui.yes") : t("ui.no");
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "\u2014";
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " ") + " UTC";
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function propertyOf(input: unknown): string | undefined {
  if (Array.isArray(input) && (input[0] === "get" || input[0] === "feature-state") && typeof input[1] === "string") return input[1];
  if (Array.isArray(input) && (input[0] === "to-number" || input[0] === "to-string")) return propertyOf(input[1]);
  return undefined;
}

const isColor = (v: unknown): v is string => typeof v === "string";

/**
 * Read one colour value (a constant or a `match` / `step` / `interpolate` expression) into legend entries.
 * Returns undefined for expressions it can't explain honestly (`case`, data-driven opacity tricks, and so on).
 */
export function legendFromColor(
  value: unknown,
  symbol: LegendSymbol,
  title: string | undefined,
  maxEntries = 12,
  t: Translate = english,
): LegendSection | undefined {
  const cap = (entries: LegendEntry[]) => ({ entries: entries.slice(0, maxEntries), more: Math.max(0, entries.length - maxEntries) });

  if (isColor(value)) {
    return { title, kind: "single", symbol, entries: [{ label: title ?? "", color: value }], more: 0 };
  }
  if (!Array.isArray(value)) return undefined;
  const [op, ...args] = value as unknown[];

  // ["case", <has a value>, <ramp>, <no-data colour>]: the ramp, plus a "No data" entry.
  if (op === "case" && args.length === 3 && isColor(args[2])) {
    const inner = legendFromColor(args[1], symbol, title, maxEntries, t);
    if (!inner || inner.kind === "single") return undefined;
    return { ...inner, entries: [...inner.entries, { label: t("legend.noData"), color: args[2] }] };
  }

  if (op === "match" && args.length >= 3) {
    const property = propertyOf(args[0]);
    const pairs = args.slice(1);
    const fallback = pairs.length % 2 === 1 ? pairs.pop() : undefined;
    const entries: LegendEntry[] = [];
    for (let i = 0; i + 1 < pairs.length; i += 2) {
      const label = Array.isArray(pairs[i]) ? (pairs[i] as unknown[]).join(", ") : String(pairs[i]);
      if (isColor(pairs[i + 1])) entries.push({ label, color: pairs[i + 1] as string });
    }
    if (isColor(fallback)) entries.push({ label: t("legend.other"), color: fallback });
    return { title: property ?? title, property, kind: "categories", symbol, ...cap(entries) };
  }

  if (op === "step" && args.length >= 2) {
    const property = propertyOf(args[0]);
    const base = args[1];
    const stops: [number, string][] = [];
    for (let i = 2; i + 1 < args.length; i += 2) stops.push([args[i] as number, args[i + 1] as string]);
    if (!isColor(base) || stops.some(([, c]) => !isColor(c))) return undefined;
    const entries: LegendEntry[] = [];
    if (stops.length === 0) {
      entries.push({ label: t("legend.all"), color: base });
    } else {
      entries.push({ label: t("legend.under", { value: formatNumber(stops[0]![0]) }), color: base });
      stops.forEach(([at, color], i) => {
        const next = stops[i + 1];
        entries.push({
          label: next ? t("legend.range", { from: formatNumber(at), to: formatNumber(next[0]) }) : t("legend.over", { value: formatNumber(at) }),
          color,
        });
      });
    }
    return { title: property ?? title, property, kind: "classes", symbol, ...cap(entries) };
  }

  if ((op === "interpolate" || op === "interpolate-hcl" || op === "interpolate-lab") && args.length >= 4) {
    const property = propertyOf(args[1]);
    const entries: LegendEntry[] = [];
    for (let i = 2; i + 1 < args.length; i += 2) {
      if (!isColor(args[i + 1])) return undefined;
      entries.push({ label: formatNumber(args[i]), color: args[i + 1] as string });
    }
    return { title: property ?? title, property, kind: "ramp", symbol, entries, more: 0 };
  }

  return undefined;
}

/** Legend sections for a set of MapLibre layers (one collection's style). Symbol (label) layers are skipped. */
export function legendFromLayers(layers: LayerSpecification[], title?: string, maxEntries?: number, t: Translate = english): LegendSection[] {
  const sections: LegendSection[] = [];
  for (const layer of layers) {
    const prop = COLOR_PROP[layer.type];
    const symbol = SYMBOL[layer.type];
    if (!prop || !symbol) continue;
    if ((layer.layout as Record<string, unknown> | undefined)?.visibility === "none") continue;
    const value = (layer.paint as Record<string, unknown> | undefined)?.[prop];
    if (value === undefined) continue;
    const section = legendFromColor(value, symbol, title, maxEntries, t);
    if (!section) continue;
    // A fill and its outline layer often share one expression: keep the first.
    const duplicate = sections.some((s) => s.kind === section.kind && JSON.stringify(s.entries) === JSON.stringify(section.entries));
    if (!duplicate) sections.push(section);
  }
  return sections;
}

/** Legend for a classified raster, from STAC `classification:classes`. */
export function legendFromClasses(classes: ClassificationClass[], title?: string): LegendSection {
  return {
    title,
    kind: "categories",
    symbol: "raster",
    entries: classes.map((c) => ({
      label: c.title ?? c.description ?? c.name ?? String(c.value),
      color: c.color_hint ? `#${c.color_hint.replace(/^#/, "")}` : "transparent",
    })),
    more: 0,
  };
}
