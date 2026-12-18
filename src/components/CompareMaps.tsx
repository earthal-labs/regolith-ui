import { Select } from "../ui/Select";
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { BBox } from "../catalog/types";
import { MapScope, usePortolan } from "../context/PortolanContext";
import { SegmentedControl } from "../ui/SegmentedControl";
import { CatalogLayers } from "./layers";
import { DEFAULT_BASEMAP, Map } from "./Map";
import { useT } from "../i18n/I18n";

export type CompareMode = "swipe" | "side-by-side";
export type CompareSide = "left" | "right";

export interface CompareSideOptions {
  /** Collection ids drawn on this side, bottom first. Without it, the side starts empty until one is picked. */
  layers?: string[];
  /** A short name shown on the map, e.g. "Coarse" or "Sharpened". Default: the picked layer's title. */
  label?: string;
}

export interface CompareMapsProps {
  /** The left (or "before") side: its layers and label. */
  left?: CompareSideOptions;
  /** The right (or "after") side: its layers and label. */
  right?: CompareSideOptions;
  /**
   * Collections offered in each side's picker. Default: every collection with data. Pass `[]` for no pickers, to compare
   * exactly the `layers` given.
   */
  choices?: string[];
  /** Start with a divider to drag ("swipe") or two maps next to each other. Default "swipe". */
  mode?: CompareMode;
  /** Show the Swipe / Side by side switch. Default true. */
  showModeSwitch?: boolean;
  /** Where the divider starts, 0 (far left) to 100. Default 50. */
  position?: number;
  /** A MapLibre style URL or object under both sides, or null for none. */
  basemap?: string | StyleSpecification | null;
  /** Where the maps open, as [west, south, east, north]. */
  bounds?: BBox;
  /** Where the maps open, as [longitude, latitude], with `zoom`. */
  center?: [number, number];
  /** The opening zoom, with `center`. */
  zoom?: number;
  /** Accessible name for the whole comparison. Default "Compare maps". */
  label?: string;
  /**
   * Make the provider's visible layers the ones being compared, so a `CatalogTimeSlider`, `Legend` or `DownloadPanel`
   * outside the maps follows them. Default true.
   */
  syncVisible?: boolean;
  /** Extra things for each map, rendered inside it (a `MapOverlay` with a `Legend`, `HoverInfo`, ...). */
  overlay?: (side: CompareSide) => ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * Two maps of the same place, kept in step, to compare two layers: drag a divider across them ("swipe"), or see them
 * next to each other. Both follow the provider's time, so one time slider plays both. Each side draws only its own
 * layers, picked from the catalog or fixed by `left.layers` and `right.layers`.
 */
export function CompareMaps({
  left = {},
  right = {},
  choices,
  mode: initialMode = "swipe",
  showModeSwitch = true,
  position: initialPosition = 50,
  basemap = DEFAULT_BASEMAP,
  bounds,
  center,
  zoom,
  label: labelGiven,
  overlay,
  syncVisible = true,
  className,
}: CompareMapsProps) {
  const { collections, titleOf, setVisibleOrder } = usePortolan();
  const t = useT();
  const label = labelGiven ?? t("compare.label");
  const [mode, setMode] = useState<CompareMode>(initialMode);
  const [position, setPosition] = useState(clamp(initialPosition));
  const [leftIds, setLeftIds] = useState<string[]>(left.layers ?? []);
  const [rightIds, setRightIds] = useState<string[]>(right.layers ?? []);
  const [maps, setMaps] = useState<{ left: MapLibreMap | null; right: MapLibreMap | null }>({ left: null, right: null });
  const frame = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const options = useMemo(() => {
    const ids = choices ?? collections.filter((c) => c.assets.length > 0 || c.itemLinks.length > 0).map((c) => c.id);
    return ids.map((id) => ({ id, title: titleOf(id) }));
  }, [choices, collections, titleOf]);

  useEffect(() => {
    if (syncVisible) setVisibleOrder([...new Set([...leftIds, ...rightIds])]);
  }, [syncVisible, leftIds, rightIds, setVisibleOrder]);

  // Keep the two views together: whichever map the person moves leads, and the other follows without echoing back.
  useEffect(() => {
    const a = maps.left;
    const b = maps.right;
    if (!a || !b) return;
    let syncing = false;
    const follow = (from: MapLibreMap, to: MapLibreMap) => () => {
      if (syncing) return;
      syncing = true;
      to.jumpTo({ center: from.getCenter(), zoom: from.getZoom(), bearing: from.getBearing(), pitch: from.getPitch() });
      syncing = false;
    };
    const ab = follow(a, b);
    const ba = follow(b, a);
    a.on("move", ab);
    b.on("move", ba);
    ab();
    return () => {
      a.off("move", ab);
      b.off("move", ba);
    };
  }, [maps.left, maps.right]);

  // Both maps change size when the layout switches.
  useEffect(() => {
    maps.left?.resize();
    maps.right?.resize();
  }, [mode, maps.left, maps.right]);

  const moveTo = useCallback((clientX: number) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setPosition(clamp(((clientX - box.left) / box.width) * 100));
  }, []);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) moveTo(e.clientX);
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const next =
      e.key === "ArrowLeft" || e.key === "ArrowDown"
        ? position - step
        : e.key === "ArrowRight" || e.key === "ArrowUp"
          ? position + step
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? 100
              : e.key === "PageDown"
                ? position - 25
                : e.key === "PageUp"
                  ? position + 25
                  : null;
    if (next === null) return;
    e.preventDefault();
    setPosition(clamp(next));
  };

  const nameOf = (side: CompareSideOptions, ids: string[], fallback: string) => side.label ?? (ids.length ? ids.map(titleOf).join(" + ") : fallback);
  const leftName = nameOf(left, leftIds, t("compare.left"));
  const rightName = nameOf(right, rightIds, t("compare.right"));

  const picker = (side: CompareSide, ids: string[], set: (ids: string[]) => void) =>
    options.length > 0 ? (
      <Select
        className="rgl-compare__pick"
        size="sm"
        hideLabel
        label={side === "left" ? t("compare.leftLayer") : t("compare.rightLayer")}
        value={ids.length === 1 ? ids[0]! : ids.length ? "__fixed" : ""}
        onChange={(v) => set(v ? [v] : [])}
        options={[
          { value: "", label: t("compare.pick") },
          ...(ids.length > 1 ? [{ value: "__fixed", label: ids.map(titleOf).join(" + "), disabled: true }] : []),
          ...options.map((o) => ({ value: o.id, label: o.title })),
        ]}
      />
    ) : null;

  const pane = (side: CompareSide, ids: string[], name: string) => (
    <div className={`rgl-compare__pane rgl-compare__pane--${side}`}>
      <MapScope>
        <Map
          basemap={basemap}
          bounds={bounds}
          center={center}
          zoom={zoom}
          label={t(side === "left" ? "compare.leftMap" : "compare.rightMap", { name })}
          // One set of zoom buttons and one scale bar is enough: the right map carries them.
          controls={side === "left" ? { zoom: false, scale: false } : {}}
          onLoad={(m) => setMaps((s) => ({ ...s, [side]: m }))}
        >
          <CatalogLayers collectionIds={ids} />
          {overlay?.(side)}
        </Map>
      </MapScope>
      <span className="rgl-compare__chip" aria-hidden="true">
        {name}
      </span>
    </div>
  );

  const swipe = mode === "swipe";
  return (
    <section
      className={["rgl-compare", `rgl-compare--${mode}`, className].filter(Boolean).join(" ")}
      aria-label={label}
      style={{ ["--rgl-compare-at" as string]: `${position}%` }}
    >
      <div className="rgl-compare__bar">
        <div className="rgl-compare__side">{picker("left", leftIds, setLeftIds)}</div>
        {showModeSwitch ? (
          <SegmentedControl<CompareMode>
            label={t("compare.by")}
            hideLabel
            value={mode}
            onChange={setMode}
            options={[
              { value: "swipe", label: t("compare.swipe") },
              { value: "side-by-side", label: t("compare.sideBySide") },
            ]}
          />
        ) : null}
        <div className="rgl-compare__side rgl-compare__side--end">{picker("right", rightIds, setRightIds)}</div>
      </div>
      <div ref={frame} className="rgl-compare__frame">
        {pane("left", leftIds, leftName)}
        {pane("right", rightIds, rightName)}
        {swipe ? (
          <div
            className="rgl-compare__divider"
            role="slider"
            tabIndex={0}
            aria-label={t("compare.divider")}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(position)}
            aria-valuetext={t("compare.at", { left: Math.round(position), leftName, right: 100 - Math.round(position), rightName })}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
          >
            <span className="rgl-compare__handle" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16">
                <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
