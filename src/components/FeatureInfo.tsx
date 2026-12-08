import * as maplibregl from "maplibre-gl";
import type { MapGeoJSONFeature, MapMouseEvent } from "maplibre-gl";
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatNumber } from "../catalog/legend";
import { LAYER_META_KEY } from "../catalog/style";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { FeatureTimeline } from "./FeatureTimeline";

export interface FeatureInfoProps {
  /** Most attributes to list. Default 20. */
  maxRows?: number;
  /** Replace the default attribute table. */
  render?: (feature: MapGeoJSONFeature, collection: PortolanCollection | undefined) => ReactNode;
  /** Under the attributes, chart the feature's value over time when its collection has a timed table join. Default true. */
  timeline?: boolean;
}

function collectionOf(feature: MapGeoJSONFeature): string | undefined {
  const meta = (feature.layer as { metadata?: Record<string, unknown> }).metadata;
  return typeof meta?.[LAYER_META_KEY] === "string" ? (meta[LAYER_META_KEY] as string) : undefined;
}

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString() : formatNumber(value);
  return String(value);
}

/** Click a feature on the map to see its attributes, labelled with the catalog's column descriptions. */
export function FeatureInfo({ maxRows = 20, render, timeline = true }: FeatureInfoProps): ReactElement | null {
  const { map, getCollection, activeTool, joins } = usePortolan();
  const [picked, setPicked] = useState<{ feature: MapGeoJSONFeature; lngLat: maplibregl.LngLat } | null>(null);
  const container = useMemo(() => (typeof document === "undefined" ? null : document.createElement("div")), []);

  useEffect(() => {
    if (!map) return;
    const ours = () =>
      (map.getStyle()?.layers ?? [])
        .filter((l) => l.type !== "raster" && typeof (l as { metadata?: Record<string, unknown> }).metadata?.[LAYER_META_KEY] === "string")
        .map((l) => l.id);
    const onClick = (e: MapMouseEvent) => {
      if (activeTool) return;
      const layers = ours();
      const features = layers.length ? map.queryRenderedFeatures(e.point, { layers }) : [];
      setPicked(features[0] ? { feature: features[0], lngLat: e.lngLat } : null);
    };
    const onMove = (e: MapMouseEvent) => {
      if (activeTool) return;
      const layers = ours();
      const hit = layers.length > 0 && map.queryRenderedFeatures(e.point, { layers }).length > 0;
      map.getCanvas().style.cursor = hit ? "pointer" : "";
    };
    map.on("click", onClick);
    map.on("mousemove", onMove);
    return () => {
      map.off("click", onClick);
      map.off("mousemove", onMove);
    };
  }, [map, activeTool]);

  useEffect(() => {
    if (!map || !picked || !container) return;
    const popup = new maplibregl.Popup({ maxWidth: "320px", className: "rgl-popup", focusAfterOpen: true })
      .setLngLat(picked.lngLat)
      .setDOMContent(container)
      .addTo(map);
    popup.on("close", () => setPicked((p) => (p === picked ? null : p)));
    return () => {
      popup.remove();
    };
  }, [map, picked, container]);

  if (!picked || !container) return null;
  const collectionId = collectionOf(picked.feature) ?? "";
  const collection = getCollection(collectionId);
  const join = joins[collectionId];
  const featureKey = join ? picked.feature.properties?.[join.featureKey ?? join.key] : undefined;
  const describe = new Map(collection?.columns.map((c) => [c.name, c.description]) ?? []);
  // Joined values (feature state, e.g. from a table join for the current time) come first: they are what the map shows.
  const state = Object.entries(picked.feature.state ?? {});
  const own = Object.entries(picked.feature.properties ?? {}).filter(([k]) => !(k in (picked.feature.state ?? {})));
  const rows = [...state, ...own].slice(0, maxRows);

  return createPortal(
    render ? (
      render(picked.feature, collection)
    ) : (
      <div className="rgl-feature">
        {collection ? <p className="rgl-feature__title">{collection.title}</p> : null}
        <table className="rgl-feature__table">
          <tbody>
            {rows.map(([key, value]) => (
              <tr key={key}>
                <th scope="row" title={describe.get(key)}>
                  {key}
                </th>
                <td>{display(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {timeline && join?.timeColumn && (typeof featureKey === "string" || typeof featureKey === "number") ? (
          <FeatureTimeline collectionId={collectionId} featureKey={featureKey} unit={collection?.columns.find((c) => c.name === join.color?.column)?.unit} />
        ) : null}
      </div>
    ),
    container,
  );
}
