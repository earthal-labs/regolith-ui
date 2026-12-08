import type { FilterSpecification } from "maplibre-gl";
import type { TableColumn } from "./types";

/** One condition a person builds in FeatureFilter. */
export interface FilterCondition {
  column: string;
  op: "==" | "!=" | ">" | ">=" | "<" | "<=" | "contains";
  value: string | number;
}

const NUMERIC = /^(u?int|integer|bigint|smallint|tinyint|hugeint|double|float|real|decimal|numeric|number)/i;

export function isNumericColumn(column: Pick<TableColumn, "type"> | undefined): boolean {
  return !!column?.type && NUMERIC.test(column.type);
}

/** Columns a person can filter on: everything but geometry and struct/bbox columns. */
export function filterableColumns(columns: TableColumn[]): TableColumn[] {
  return columns.filter((c) => !/^(geometry|geography|struct|list|blob)/i.test(c.type ?? "") && c.name !== "bbox");
}

/** Turn conditions into a MapLibre filter expression. Returns undefined when there are none. */
export function conditionsToFilter(conditions: FilterCondition[], match: "all" | "any" = "all"): FilterSpecification | undefined {
  if (conditions.length === 0) return undefined;
  const parts = conditions.map((c): unknown[] => {
    if (c.op === "contains") return ["in", String(c.value).toLowerCase(), ["downcase", ["to-string", ["get", c.column]]]];
    if (typeof c.value === "number") return [c.op, ["to-number", ["get", c.column]], c.value];
    return [c.op, ["to-string", ["get", c.column]], c.value];
  });
  return [match, ...parts] as unknown as FilterSpecification;
}

/**
 * Evaluate the subset of MapLibre expressions that conditionsToFilter produces against plain properties,
 * so tables and lists can apply the same filter as the map.
 */
export function evaluateFilter(expr: unknown, props: Record<string, unknown>): boolean {
  return Boolean(evaluate(expr, props));
}

function evaluate(expr: unknown, props: Record<string, unknown>): unknown {
  if (!Array.isArray(expr)) return expr;
  const [op, ...args] = expr as [string, ...unknown[]];
  const v = (i: number) => evaluate(args[i], props);
  switch (op) {
    case "all":
      return args.every((a) => Boolean(evaluate(a, props)));
    case "any":
      return args.some((a) => Boolean(evaluate(a, props)));
    case "!":
      return !v(0);
    case "get":
      return props[String(args[0])];
    case "to-string": {
      const x = v(0);
      return x === null || x === undefined ? "" : String(x);
    }
    case "to-number":
      return Number(v(0));
    case "downcase":
      return String(v(0)).toLowerCase();
    case "in": {
      const needle = v(0);
      const hay = v(1);
      return typeof hay === "string" ? hay.includes(String(needle)) : Array.isArray(hay) ? hay.includes(needle) : false;
    }
    case "==":
      return v(0) === v(1);
    case "!=":
      return v(0) !== v(1);
    case ">":
      return (v(0) as number) > (v(1) as number);
    case ">=":
      return (v(0) as number) >= (v(1) as number);
    case "<":
      return (v(0) as number) < (v(1) as number);
    case "<=":
      return (v(0) as number) <= (v(1) as number);
    default:
      return true; // unknown parts don't hide rows
  }
}
