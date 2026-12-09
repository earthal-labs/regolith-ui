import type { MapGeoJSONFeature, MapMouseEvent } from "maplibre-gl";
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { matches } from "../ui/media";
import { formatNumber, legendFromLayers } from "../catalog/legend";
import { LAYER_META_KEY } from "../catalog/style";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { guessLabelColumn } from "../data/useFeatureRows";
import { joinedValuesAt, useJoinTable } from "./useTableJoin";

export interface HoverInfoProps {
  /** Column to show as the feature's name, per collection id. Default a name-like column. */
  nameColumns?: Record<string, string>;
  /** Column to show the value of, per collection id. Default the column the layer is coloured by. */
  valueColumns?: Record<string, string>;
  /** Units per column name, added to values. Default each column's `unit` in the catalog, if any. */
  units?: Record<string, string>;
  /** Replace the default content. */
  render?: (feature: MapGeoJSONFeature, collection: PortolanCollection | undefined) => ReactNode;
}

function value(feature: MapGeoJSONFeature, column: string, live?: Record<string, unknown>): unknown {
  return live?.[column] ?? (feature.state as Record<string, unknown> | undefined)?.[column] ?? feature.properties?.[column];
}

/**
 * A small readout that follows the mouse over the map: the feature's name and the value it is coloured by, for the
 * current time. Mouse only, and hidden from assistive technology: clicking (FeatureInfo) stays the accessible path.
 */
export function HoverInfo({ nameColumns = {}, valueColumns = {}, units = {}, render }: HoverInfoProps): ReactElement | null {
  const { map, getCollection, renderedLayers, activeTool, joins, time } = usePortolan();
  const [hover, setHover] = useState<{ feature: MapGeoJSONFeature; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!map) return;
    if (matches("(hover: none)")) return;
    const ours = () =>
      (map.getStyle()?.layers ?? [])
        .filter((l) => l.type !== "raster" && typeof (l as { metadata?: Record<string, unknown> }).metadata?.[LAYER_META_KEY] === "string")
        .map((l) => l.id);
    const onMove = (e: MapMouseEvent) => {
      if (activeTool) return setHover(null);
      const layers = ours();
      const feature = layers.length ? map.queryRenderedFeatures(e.point, { layers })[0] : undefined;
      setHover(feature ? { feature, x: e.point.x, y: e.point.y } : null);
    };
    const onLeave = () => setHover(null);
    map.on("mousemove", onMove);
    map.on("mouseout", onLeave);
    return () => {
      map.off("mousemove", onMove);
      map.off("mouseout", onLeave);
    };
  }, [map, activeTool]);

  const collectionId = hover ? ((hover.feature.layer as { metadata?: Record<string, unknown> }).metadata?.[LAYER_META_KEY] as string | undefined) : undefined;
  const collection = collectionId ? getCollection(collectionId) : undefined;
  const styled = useMemo(
    () => (collectionId ? legendFromLayers(renderedLayers[collectionId] ?? []).find((s) => s.property)?.property : undefined),
    [collectionId, renderedLayers],
  );
  // A timed join's value follows the slider while the mouse rests, instead of the value when it last moved.
  const join = collectionId ? joins[collectionId] : undefined;
  const { table } = useJoinTable(join?.timeColumn ? join : undefined);
  const key = join ? hover?.feature.properties?.[join.featureKey ?? join.key] : undefined;
  const live = join?.timeColumn && table && (typeof key === "string" || typeof key === "number") ? joinedValuesAt(join, table, key, time) : undefined;
  if (!map || !hover) return null;

  let content: ReactNode;
  if (render) content = render(hover.feature, collection);
  else {
    const props = Object.keys(hover.feature.properties ?? {});
    const nameColumn = (collectionId && nameColumns[collectionId]) || guessLabelColumn(props);
    const valueColumn = (collectionId && valueColumns[collectionId]) || styled;
    const name = nameColumn ? value(hover.feature, nameColumn, live) : undefined;
    const v = valueColumn ? value(hover.feature, valueColumn, live) : undefined;
    const unit = valueColumn ? (units[valueColumn] ?? collection?.columns.find((c) => c.name === valueColumn)?.unit) : undefined;
    if ((name === undefined || name === null) && (v === undefined || v === null)) return null;
    content = (
      <>
        {name !== undefined && name !== null ? <span className="rgl-hover__name">{String(name)}</span> : null}
        {v !== undefined && v !== null ? (
          <span className="rgl-hover__value">
            {typeof v === "number" ? formatNumber(v) : String(v)}
            {unit ? ` ${unit}` : ""}
          </span>
        ) : null}
      </>
    );
  }

  return createPortal(
    <div className="rgl-hover" aria-hidden="true" style={{ transform: `translate(${hover.x + 14}px, ${hover.y + 14}px)` }}>
      {content}
    </div>,
    map.getContainer(),
  );
}
