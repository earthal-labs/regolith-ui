import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useMemo, useRef } from "react";
import type { RasterRamp } from "../catalog/colormap";
import { filterableColumns, isNumericColumn } from "../catalog/filter";
import type { CrsDefinition } from "../catalog/crs";
import { decodeRasterFrame, frameLevels } from "../catalog/rasterFrames";
import { levelValues } from "../catalog/symbology";
import type { JoinedTable, TableJoin } from "../catalog/table";
import type { SymbologyField, SymbologyTarget, VectorGeometry } from "../catalog/symbologyTarget";
import type { TableColumn } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { fieldReader, type LayerSet, type VectorSymbology } from "./useMapLayers";
import { warpCogCached } from "./warpedLayerSet";

const GEOMETRY: Record<string, VectorGeometry> = {
  fill: "polygon",
  "fill-extrusion": "polygon",
  line: "line",
  circle: "point",
  symbol: "point",
  heatmap: "point",
};

/** The geometry kinds a layer set draws (a fallback style draws all three). */
export function setGeometry(set: LayerSet): VectorGeometry[] {
  return [...new Set(set.layers.map((l) => GEOMETRY[l.type]).filter((g): g is VectorGeometry => !!g))];
}

/** Every feature property seen in the loaded tiles of a set's vector and GeoJSON sources. */
export function sourceValues(map: MapLibreMap, set: LayerSet, field: string): unknown[] {
  const out: unknown[] = [];
  const seen = new Set<string>();
  for (const layer of set.layers) {
    const source = (layer as { source?: string }).source;
    const sourceLayer = (layer as { "source-layer"?: string })["source-layer"];
    const key = `${source}|${sourceLayer ?? ""}`;
    if (!source || seen.has(key) || !map.getSource(source)) continue;
    seen.add(key);
    // A feature split over tiles shows up once per tile: count it once by id when it has one.
    const ids = new Set<string | number>();
    for (const f of map.querySourceFeatures(source, sourceLayer ? { sourceLayer } : undefined)) {
      if (f.id !== undefined) {
        if (ids.has(f.id)) continue;
        ids.add(f.id);
      }
      out.push(f.properties?.[field]);
    }
  }
  return out;
}

/** A field's type from a sample of values: number when every non-empty value is one. */
export function sampleType(values: unknown[]): "number" | "string" | undefined {
  let any = false;
  for (const v of values) {
    if (v === null || v === undefined || v === "") continue;
    any = true;
    if (typeof v !== "number" && typeof v !== "bigint") return "string";
  }
  return any ? "number" : undefined;
}

export interface VectorSymbologyOptions {
  /** Catalog columns (STAC `table:columns`) with titles and types. */
  columns?: TableColumn[];
  /** Fields from PMTiles metadata (`vector_layers[].fields`: name to "Number" / "String" / "Boolean"). */
  tileFields?: Record<string, string>;
  /** A join colouring these tiles, and its table once loaded. */
  join?: TableJoin;
  table?: JoinedTable | null;
  /** Every feature, when the layer holds them all in memory (GeoParquet). Otherwise values come from loaded tiles. */
  features?: GeoJSON.Feature[];
}

const ID_LIKE = /^(id|fid|objectid|gid|ogc_fid|geoid|fips|bbox)$/i;

/**
 * Register what a vector layer offers the Symbology panel, and return how to apply the symbology in effect. Fields come
 * from the catalog's columns, the tiles' metadata and a join's table; joined columns are read from feature state.
 */
export function useVectorSymbology(collectionId: string, set: LayerSet | null, options: VectorSymbologyOptions): VectorSymbology {
  const { map, symbologyFor, setSymbologyTarget } = usePortolan();
  const { columns, tileFields, join, table, features } = options;

  const joinedColumns = useMemo(() => {
    if (!join || !table) return [] as string[];
    const first = table.rows.values().next().value?.[0];
    return first ? Object.keys(first).filter((c) => c !== join.key && c !== join.timeColumn) : [];
  }, [join, table]);

  const fields = useMemo<SymbologyField[]>(() => {
    const byName = new Map<string, SymbologyField>();
    const titled = new Map((columns ?? []).map((c) => [c.name, c]));
    const add = (name: string, type: SymbologyField["type"] | undefined, joined = false) => {
      if (!name || ID_LIKE.test(name) || byName.has(name) || !type) return;
      const c = titled.get(name);
      byName.set(name, { name, type, ...(c?.title ? { title: c.title } : {}), ...(c?.unit ? { unit: c.unit } : {}), ...(joined ? { joined } : {}) });
    };
    // Joined values first: they are what a joined layer is about (the forecast, not the county name).
    if (table && join) {
      const rows = table.rows.values().next().value ?? [];
      for (const c of joinedColumns) add(c, sampleType(rows.slice(0, 200).map((r) => r[c])), true);
    }
    for (const c of filterableColumns(columns ?? [])) add(c.name, isNumericColumn(c) ? "number" : c.type ? "string" : undefined);
    for (const [name, kind] of Object.entries(tileFields ?? {})) add(name, kind === "Number" ? "number" : "string");
    if (features?.length) {
      const names = new Set(features.slice(0, 50).flatMap((f) => Object.keys(f.properties ?? {})));
      for (const name of names) add(name, sampleType(features.slice(0, 500).map((f) => f.properties?.[name])));
    }
    return [...byName.values()];
  }, [columns, tileFields, table, join, joinedColumns, features]);

  // The target reads the latest map, set and table without re-registering on every render.
  const live = useRef({ map, set, table, features, joinedColumns });
  live.current = { map, set, table, features, joinedColumns };

  const geometryKey = set ? setGeometry(set).join() : "";
  const fieldsKey = JSON.stringify(fields);
  useEffect(() => {
    if (!set) return;
    const target: SymbologyTarget = {
      kind: "vector",
      geometry: setGeometry(set),
      fields,
      values: async (field) => {
        const { map: m, set: s, table: t, features: fs, joinedColumns: jc } = live.current;
        if (t && jc.includes(field)) {
          // Every row over every time, so colours mean the same thing as the time slider moves.
          const out: unknown[] = [];
          for (const rows of t.rows.values()) for (const r of rows) out.push(r[field]);
          return { values: out, scope: "all" };
        }
        if (fs) return { values: fs.map((f) => f.properties?.[field]), scope: "all" };
        return { values: m && s ? sourceValues(m, s, field) : [], scope: "view" };
      },
    };
    setSymbologyTarget(collectionId, target);
    return () => setSymbologyTarget(collectionId, null);
    // fields and the geometry are compared by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId, geometryKey, fieldsKey, setSymbologyTarget, !!set]);

  const symbology = symbologyFor(collectionId);
  // A symbology naming a field this layer doesn't have (the data changed since it was saved) is ignored, not drawn grey.
  const usable = symbology && (symbology.type === "single" || !symbology.field || fields.some((f) => f.name === symbology.field)) ? symbology : undefined;
  const valueOf = useMemo(() => fieldReader(joinedColumns), [joinedColumns]);
  return { symbology: usable, valueOf, key: joinedColumns.join() };
}

/**
 * Register a single-band raster with the Symbology panel. `href` gives the file to sample for stretches and breaks (the
 * current step's, for a time series); a small overview is read, so it costs one modest request.
 */
export function useRasterSymbologyTarget(collectionId: string, base: RasterRamp | undefined, href: string | undefined, crs?: CrsDefinition): void {
  const { setSymbologyTarget, fetch } = usePortolan();
  const hrefRef = useRef(href);
  hrefRef.current = href;
  const crsRef = useRef(crs);
  crsRef.current = crs;
  const baseKey = base ? JSON.stringify(base) : "";
  const ready = !!href;
  useEffect(() => {
    if (!base || !ready) return;
    const values = async () => {
      const at = hrefRef.current;
      if (!at) return [];
      if (crsRef.current) {
        // Another projection: sample the overview the warped layer already read.
        const { source } = await warpCogCached(at, crsRef.current);
        return levelValues(frameLevels(source.bands[0]!, { ...base, nodata: base.nodata ?? source.nodata ?? undefined }), base);
      }
      const frame = await decodeRasterFrame(at, base, fetch, undefined, SAMPLE_WIDTH);
      return levelValues(frame.data, base);
    };
    setSymbologyTarget(collectionId, { kind: "raster", ramp: base, values });
    return () => setSymbologyTarget(collectionId, null);
    // base is compared by value through baseKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId, baseKey, ready, fetch, setSymbologyTarget]);
}

/** Pixels across read to sample a raster's values: enough for stable percentiles, small enough to be quick. */
export const SAMPLE_WIDTH = 512;
