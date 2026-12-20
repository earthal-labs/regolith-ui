import { useEffect, useMemo, useState } from "react";
import { evaluateFilter } from "../catalog/filter";
import { geometryBBox, zoomToBBox, type FitsBounds } from "../catalog/geo";
import { readGeoParquetCached } from "../catalog/geoparquet";
import { bboxIntersects, isGeoParquet } from "../catalog/render";
import type { BBox, PortolanCollection } from "../catalog/types";
import { useCollection, usePortolan } from "../context/PortolanContext";

export interface FeatureRow {
  id: number;
  props: Record<string, unknown>;
  bbox?: BBox;
}

export interface UseFeatureRowsOptions {
  /** Keep only rows whose bounds touch the current map view. Default false. */
  inView?: boolean;
  /** Largest file (bytes) to read in the browser. Default 25 MB. */
  maxBytes?: number;
}

export interface FeatureRowsState {
  collection: PortolanCollection | undefined;
  status: "none" | "too-big" | "loading" | "error" | "ready";
  error: string | null;
  /** Every row of the file. */
  all: FeatureRow[];
  /** Rows after the collection's shared attribute filter (and the map view, with `inView`). */
  rows: FeatureRow[];
  /** Non-geometry columns, from the catalog or the first row. */
  columns: string[];
  /** The column that best names a row (NAME, title, label…). */
  labelColumn: string | undefined;
  filtered: boolean;
}

/**
 * Whether a catalog column holds geometry or bounds rather than a value to show: typed as geometry, a struct, or the
 * usual geometry name stored as WKB `binary` (how many writers describe a GeoParquet geometry column).
 */
export function isGeometryOrBBoxColumn(c: { name: string; type?: string }): boolean {
  const type = c.type ?? "";
  return (
    /^(geometry|geography|struct)/i.test(type) ||
    c.name === "bbox" ||
    (/^binary/i.test(type) && /^(geometry|geom|geog|wkb_geometry|the_geom|shape)$/i.test(c.name))
  );
}

/** Find the column that best names a feature. */
export function guessLabelColumn(columns: string[]): string | undefined {
  return (
    columns.find((c) => /^(name|title|namelsad|label|site_name|naam|nom|nombre)$/i.test(c)) ??
    columns.find((c) => /name|naam/i.test(c)) ??
    columns.find((c) => !/^(fid|id|objectid)$/i.test(c)) ??
    columns[0]
  );
}

/**
 * The rows of a collection's GeoParquet data, read once in the browser and kept in step with the
 * shared filter for that collection. The building block behind AttributeTable, Chart, SummaryStats
 * and FeatureSearch; use it for your own data widgets.
 */
export function useFeatureRows(collectionId: string, { inView = false, maxBytes = 25_000_000 }: UseFeatureRowsOptions = {}): FeatureRowsState {
  const collection = useCollection(collectionId);
  const { filters, viewBBox, status: catalogStatus } = usePortolan();
  const asset = collection?.assets.find((a) => a.roles.includes("data") && isGeoParquet(a));
  const tooBig = !!asset?.size && asset.size > maxBytes;
  const [all, setAll] = useState<FeatureRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!asset || tooBig) return;
    let live = true;
    setAll(null);
    setError(null);
    readGeoParquetCached(asset.href, { allowPlain: true })
      .then((fc) => live && setAll(fc.features.map((f, i) => ({ id: i, props: f.properties ?? {}, bbox: f.geometry ? geometryBBox(f.geometry) : undefined }))))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [asset, tooBig]);

  const columns = useMemo(() => {
    const fromCatalog = collection?.columns.filter((c) => !isGeometryOrBBoxColumn(c)).map((c) => c.name);
    if (fromCatalog?.length) return fromCatalog;
    return Object.keys(all?.[0]?.props ?? {});
  }, [collection, all]);

  const filter = filters[collectionId];
  const rows = useMemo(
    () => (all ?? []).filter((r) => (!filter || evaluateFilter(filter, r.props)) && (!inView || !viewBBox || !r.bbox || bboxIntersects(r.bbox, viewBBox))),
    [all, filter, inView, viewBBox],
  );

  // Until the catalog is read there is no telling whether the collection has a table: that is loading, not "none".
  const waiting = !collection && catalogStatus === "loading";
  const status = !asset ? (waiting ? "loading" : "none") : tooBig ? "too-big" : error ? "error" : all ? "ready" : "loading";
  return { collection, status, error, all: all ?? [], rows, columns, labelColumn: guessLabelColumn(columns), filtered: !!filter };
}

/** Numbers from a column, skipping blanks and text. */
export function numericValues(rows: FeatureRow[], column: string): number[] {
  const out: number[] = [];
  for (const r of rows) {
    const v = r.props[column];
    const n = typeof v === "number" ? v : typeof v === "bigint" ? Number(v) : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** Fit the map to a row's bounds. */
export function zoomToRow(map: FitsBounds | null, row: FeatureRow, maxZoom = 14) {
  zoomToBBox(map, row.bbox, { padding: 48, maxZoom });
}
