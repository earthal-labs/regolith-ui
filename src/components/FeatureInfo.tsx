import * as maplibregl from "maplibre-gl";
import type { MapGeoJSONFeature, MapMouseEvent } from "maplibre-gl";
import { X } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatNumber } from "../catalog/legend";
import { LAYER_META_KEY } from "../catalog/style";
import { columnLabel, type PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { PHONE_SHEET_EVENT } from "../ui/phoneSheet";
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

const NARROW = "(max-width: 720px)";
const narrowNow = () => typeof window !== "undefined" && !!window.matchMedia?.(NARROW).matches;

/** Whether the screen is phone-sized, following changes (rotation, resizing). */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(narrowNow);
  useEffect(() => {
    const mq = typeof window !== "undefined" ? window.matchMedia?.(NARROW) : undefined;
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return narrow;
}

/**
 * Click a feature on the map to see its attributes, labelled with the catalog's column titles. On wide screens it opens
 * as a popup at the feature; on phones it docks as a sheet along the bottom of the map. When the collection's
 * `regolith:join` names a `label` property, the feature's name is the heading and the label and key are not listed.
 */
export function FeatureInfo({ maxRows = 20, render, timeline = true }: FeatureInfoProps): ReactElement | null {
  const { map, getCollection, activeTool, joins } = usePortolan();
  const [picked, setPicked] = useState<{ feature: MapGeoJSONFeature; lngLat: maplibregl.LngLat } | null>(null);
  const container = useMemo(() => (typeof document === "undefined" ? null : document.createElement("div")), []);
  const narrow = useNarrow();
  const titleId = useId();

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

  // Wide screens: a MapLibre popup at the feature, without MapLibre's own close button (ours is in the header).
  useEffect(() => {
    if (!map || !picked || !container || narrow) return;
    const popup = new maplibregl.Popup({ maxWidth: "340px", className: "rgl-popup", focusAfterOpen: true, closeButton: false })
      .setLngLat(picked.lngLat)
      .setDOMContent(container)
      .addTo(map);
    popup.on("close", () => setPicked((p) => (p === picked ? null : p)));
    return () => {
      popup.remove();
    };
  }, [map, picked, container, narrow]);

  // Escape closes, wherever focus is in the popup or sheet.
  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && document.activeElement?.closest(".rgl-popup, .rgl-feature-sheet")) setPicked(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picked]);

  // Phones have room for one sheet: tell open panels to close, and close when a panel opens.
  useEffect(() => {
    if (!narrow || !picked) return;
    window.dispatchEvent(new CustomEvent(PHONE_SHEET_EVENT, { detail: "feature" }));
    const onSheet = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "feature") setPicked(null);
    };
    window.addEventListener(PHONE_SHEET_EVENT, onSheet);
    return () => window.removeEventListener(PHONE_SHEET_EVENT, onSheet);
  }, [narrow, picked]);

  // The sheet takes focus when it opens, like the popup does, so keyboard and screen reader users land in it.
  const [sheet, setSheet] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (sheet && picked) sheet.focus({ preventScroll: true });
  }, [sheet, picked]);

  if (!picked || !container) return null;
  const collectionId = collectionOf(picked.feature) ?? "";
  const collection = getCollection(collectionId);
  const join = joins[collectionId];
  const keyProperty = join ? (join.featureKey ?? join.key) : undefined;
  const featureKey = keyProperty ? picked.feature.properties?.[keyProperty] : undefined;
  const name = join?.label ? picked.feature.properties?.[join.label] : undefined;
  const hasName = name !== undefined && name !== null && name !== "";
  const columns = new Map(collection?.columns.map((c) => [c.name, c]) ?? []);
  // Joined values (feature state, e.g. from a table join for the current time) come first: they are what the map shows.
  const stateValues = picked.feature.state ?? {};
  const state = Object.entries(stateValues);
  const own = Object.entries(picked.feature.properties ?? {}).filter(([k]) => !(k in stateValues) && !(hasName && (k === join?.label || k === keyProperty)));
  const rows = [...state, ...own].slice(0, maxRows);
  const timeColumn = join?.color?.column ?? join?.columns?.[0];
  const close = () => setPicked(null);

  const content = render ? (
    render(picked.feature, collection)
  ) : (
    <div className="rgl-feature" role={narrow ? "dialog" : undefined} aria-labelledby={titleId}>
      <div className="rgl-feature__head">
        <div className="rgl-feature__heading">
          <p className="rgl-feature__title" id={titleId}>
            {hasName ? String(name) : (collection?.title ?? "Feature")}
          </p>
          {hasName && collection ? <p className="rgl-feature__sub">{collection.title}</p> : null}
        </div>
        <button type="button" className="rgl-icon-button rgl-feature__close" onClick={close} aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="rgl-feature__body">
        <table className="rgl-feature__table">
          <tbody>
            {rows.map(([key, value]) => {
              const column = columns.get(key);
              const unit = typeof value === "number" && column?.unit ? ` ${column.unit}` : "";
              return (
                <tr key={key}>
                  <th scope="row" title={column?.description}>
                    {columnLabel(column, key)}
                  </th>
                  <td>
                    {display(value)}
                    {unit}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {timeline && join?.timeColumn && (typeof featureKey === "string" || typeof featureKey === "number") ? (
          <FeatureTimeline
            collectionId={collectionId}
            featureKey={featureKey}
            unit={timeColumn ? columns.get(timeColumn)?.unit : undefined}
            heading={timeColumn ? `${columnLabel(columns.get(timeColumn), timeColumn)} over time` : undefined}
          />
        ) : null}
      </div>
    </div>
  );

  // Phones: a sheet docked along the bottom of the map, so the popup never hangs off-screen or hides the feature.
  if (narrow && map)
    return createPortal(
      <div className="rgl-feature-sheet" ref={setSheet} tabIndex={-1}>
        {content}
      </div>,
      map.getContainer(),
    );
  return createPortal(content, container);
}
