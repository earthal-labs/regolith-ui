import type { LayerSpecification, Map as MapLibreMap, SourceSpecification } from "maplibre-gl";
import { useEffect, useState } from "react";
import { joinColorExpression, loadJoinTable, type JoinedTable, type TableJoin } from "../catalog/table";
import { stepIndexAt } from "../catalog/time";
import { usePortolan } from "../context/PortolanContext";
import { useT } from "../i18n/I18n";
import type { LayerSet } from "./useMapLayers";

const COLOR_PROP: Partial<Record<LayerSpecification["type"], string>> = {
  fill: "fill-color",
  "fill-extrusion": "fill-extrusion-color",
  circle: "circle-color",
  line: "line-color",
};

const joins = (layer: LayerSpecification, join: TableJoin) => !join.sourceLayer || (layer as { "source-layer"?: string })["source-layer"] === join.sourceLayer;

/** Set up a layer set for a join: features get ids from the key property, and colours follow the joined values. */
export function applyJoin(set: LayerSet, join: TableJoin | undefined): LayerSet {
  if (!join) return set;
  const featureKey = join.featureKey ?? join.key;
  const sources: Record<string, SourceSpecification> = {};
  for (const [id, s] of Object.entries(set.sources)) {
    sources[id] = s.type === "vector" ? ({ ...s, promoteId: join.sourceLayer ? { [join.sourceLayer]: featureKey } : featureKey } as SourceSpecification) : s;
  }
  if (!join.color) return { sources, layers: set.layers };
  const color = joinColorExpression(join.color);
  // Polygon outlines keep their own colour when a fill on the same tile layer carries the values.
  const filled = new Set(set.layers.filter((l) => l.type === "fill" && joins(l, join)).map((l) => (l as { "source-layer"?: string })["source-layer"]));
  const layers = set.layers.map((l) => {
    const prop = COLOR_PROP[l.type];
    if (!prop || !joins(l, join) || !("source" in l) || sources[l.source as string]?.type !== "vector") return l;
    if (l.type === "line" && filled.has((l as { "source-layer"?: string })["source-layer"])) return l;
    return { ...l, paint: { ...(l.paint as object), [prop]: color } } as LayerSpecification;
  });
  return { sources, layers };
}

/** Load a join's table, cached. Also handy for a TimeSlider: pass `table.times` as its steps. */
export function useJoinTable(join: TableJoin | undefined): { table: JoinedTable | null; error: Error | null } {
  const [state, setState] = useState<{ table: JoinedTable | null; error: Error | null }>({ table: null, error: null });
  const key = join ? JSON.stringify([join.url, join.key, join.timeColumn, join.columns, join.color?.column]) : "";
  useEffect(() => {
    if (!join) return;
    let live = true;
    setState({ table: null, error: null });
    loadJoinTable(join)
      .then((table) => live && setState({ table, error: null }))
      .catch((e: unknown) => live && setState({ table: null, error: e instanceof Error ? e : new Error(String(e)) }));
    return () => {
      live = false;
    };
    // The join is compared by value through key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

function sourceLayersOf(set: LayerSet, sourceId: string, join: TableJoin): string[] {
  if (join.sourceLayer) return [join.sourceLayer];
  const names = set.layers.filter((l) => "source" in l && l.source === sourceId).map((l) => (l as { "source-layer"?: string })["source-layer"]);
  return [...new Set(names.filter((n): n is string => !!n))];
}

/** The table time a join shows at `time`: the day containing it for daily tables, else the nearest. */
export function joinStep(join: TableJoin, table: JoinedTable, time: string | null): string {
  return join.timeColumn ? (table.times[stepIndexAt(table.times, time)] ?? "") : "";
}

/**
 * One feature's joined values at `time` (the same step the map is coloured from), without the key and time columns.
 * Undefined when the table has no row for it.
 */
export function joinedValuesAt(join: TableJoin, table: JoinedTable, featureKey: string | number, time: string | null): Record<string, unknown> | undefined {
  const row = table.rows.get(joinStep(join, table, time))?.find((r) => String(r[join.key]) === String(featureKey));
  if (!row) return undefined;
  return Object.fromEntries(Object.entries(row).filter(([c]) => c !== join.key && c !== join.timeColumn));
}

/** Write the joined values for the slider's `time` into feature state on the map. */
export function setJoinedState(map: MapLibreMap, set: LayerSet, join: TableJoin, table: JoinedTable, time: string | null): void {
  setJoinedStep(map, set, join, table, joinStep(join, table, time));
}

/**
 * Write one table step's values (a time from `table.times`, as `joinStep` returns) into feature state. Never pass a step
 * back through `setJoinedState`: a daily step is midnight UTC, which is the evening before in the Americas, so it would
 * resolve to the previous day (v0.13.1).
 */
export function setJoinedStep(map: MapLibreMap, set: LayerSet, join: TableJoin, table: JoinedTable, step: string): void {
  const rows = table.rows.get(step) ?? [];
  const valueColumns = Object.keys(rows[0] ?? {}).filter((c) => c !== join.key && c !== join.timeColumn);
  for (const [sourceId, source] of Object.entries(set.sources)) {
    if (source.type !== "vector" || !map.getSource(sourceId)) continue;
    for (const sourceLayer of sourceLayersOf(set, sourceId, join)) {
      map.removeFeatureState({ source: sourceId, sourceLayer });
      for (const row of rows) {
        const id = row[join.key];
        if (id === null || id === undefined) continue;
        const state: Record<string, unknown> = {};
        for (const c of valueColumns) state[c] = row[c];
        map.setFeatureState({ source: sourceId, sourceLayer, id: id as string | number }, state);
      }
    }
  }
}

/** Keep a layer set's feature state in step with its join table and the shared time. Returns the table's problem, if any. */
export function useTableJoin(collectionId: string, set: LayerSet | null, join: TableJoin | undefined): string | null {
  const { map, time, setJoin } = usePortolan();
  const t = useT();
  const { table, error } = useJoinTable(join);
  const joinKey = join ? JSON.stringify(join) : "";
  useEffect(() => {
    if (!join) return;
    setJoin(collectionId, join);
    return () => setJoin(collectionId, null);
    // join is compared by value through joinKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId, joinKey, setJoin]);
  // Only the table step matters: an hourly slider over a daily table rewrites feature state once a day, not every hour.
  const step = join && table ? joinStep(join, table, time) : "";
  useEffect(() => {
    if (!map || !set || !join || !table) return;
    const apply = () => setJoinedStep(map, set, join, table, step);
    // Sources are added by useMapLayers in the same commit; wait for the style to have them.
    if (Object.keys(set.sources).every((id) => map.getSource(id))) apply();
    else map.once("idle", apply);
    // join is compared through its table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, set, table, step]);
  return error ? t("layer.joinFailed", { url: join?.url ?? "", message: error.message }) : null;
}
