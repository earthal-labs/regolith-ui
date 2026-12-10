import { Ruler, Spline, SquareDashed } from "lucide-react";
import type { GeoJSONSource, MapMouseEvent } from "maplibre-gl";
import { useEffect, useId, useMemo, useState } from "react";
import { formatArea, formatDistance, pathLength, ringArea } from "../catalog/geo";
import { usePortolan } from "../context/PortolanContext";
import { EmptyState } from "../ui/Skeleton";

export interface MeasureProps {
  units?: "metric" | "imperial";
  className?: string;
}

const SOURCE = "regolith:__measure";
const COLOR = "#c2410c";

/** Measure a distance or an area by clicking points on the map. */
export function Measure({ units: initialUnits = "metric", className }: MeasureProps) {
  const { map, setActiveTool } = usePortolan();
  const [mode, setMode] = useState<"distance" | "area" | null>(null);
  const [points, setPoints] = useState<[number, number][]>([]);
  const [units, setUnits] = useState(initialUnits);
  const unitsId = useId();

  // Draw layer, added once.
  useEffect(() => {
    if (!map) return;
    if (!map.getSource(SOURCE)) {
      map.addSource(SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: `${SOURCE}/fill`,
        type: "fill",
        source: SOURCE,
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": COLOR, "fill-opacity": 0.15 },
      });
      map.addLayer({
        id: `${SOURCE}/line`,
        type: "line",
        source: SOURCE,
        filter: ["!=", ["geometry-type"], "Point"],
        paint: { "line-color": COLOR, "line-width": 2, "line-dasharray": [2, 1] },
      });
      map.addLayer({
        id: `${SOURCE}/point`,
        type: "circle",
        source: SOURCE,
        filter: ["==", ["geometry-type"], "Point"],
        paint: { "circle-color": "#ffffff", "circle-radius": 4, "circle-stroke-color": COLOR, "circle-stroke-width": 2 },
      });
    }
    return () => {
      try {
        for (const id of [`${SOURCE}/point`, `${SOURCE}/line`, `${SOURCE}/fill`]) if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(SOURCE)) map.removeSource(SOURCE);
      } catch {
        // map already gone
      }
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const features: GeoJSON.Feature[] = points.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } }));
    if (points.length > 1) {
      features.push(
        mode === "area" && points.length > 2
          ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...points, points[0]!]] } }
          : { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: points } },
      );
    }
    (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });
  }, [map, points, mode]);

  useEffect(() => {
    if (!map || !mode) return;
    setActiveTool("measure");
    const onClick = (e: MapMouseEvent) => {
      e.preventDefault();
      setPoints((p) => [...p, [e.lngLat.lng, e.lngLat.lat]]);
    };
    map.getCanvas().style.cursor = "crosshair";
    map.doubleClickZoom.disable();
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
      map.getCanvas().style.cursor = "";
      map.doubleClickZoom.enable();
      setActiveTool(null);
    };
  }, [map, mode, setActiveTool]);

  const result = useMemo(() => {
    if (mode === "area")
      return points.length > 2 ? `${formatArea(ringArea(points), units)} (perimeter ${formatDistance(pathLength([...points, points[0]!]), units)})` : null;
    return points.length > 1 ? formatDistance(pathLength(points), units) : null;
  }, [points, mode, units]);

  const start = (m: "distance" | "area") => {
    setPoints([]);
    setMode(m);
  };
  const done = () => {
    setPoints([]);
    setMode(null);
  };
  const modeButton = (m: "distance" | "area", primary: boolean) => (
    <button
      type="button"
      className={["rgl-button", primary ? "rgl-button--primary" : ""].filter(Boolean).join(" ")}
      aria-pressed={primary ? undefined : mode === m}
      onClick={() => start(m)}
    >
      {m === "distance" ? <Spline size={16} aria-hidden="true" /> : <SquareDashed size={16} aria-hidden="true" />}
      <span className="rgl-trim">{m === "distance" ? "Distance" : "Area"}</span>
    </button>
  );

  // Measuring is an action: buttons first, then the readout and its settings once one is pressed.
  if (!mode) {
    return (
      <div className={["rgl-panel rgl-measure", className].filter(Boolean).join(" ")}>
        <EmptyState
          compact
          icon={<Ruler size={22} />}
          heading="Measure the map"
          headingLevel={3}
          action={
            <div className="rgl-measure__start" role="group" aria-label="Measure">
              {modeButton("distance", true)}
              {modeButton("area", true)}
            </div>
          }
        >
          <p>Pick a distance or an area.</p>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={["rgl-panel rgl-measure", className].filter(Boolean).join(" ")}>
      <div className="rgl-measure__modes" role="group" aria-label="Measure">
        {modeButton("distance", false)}
        {modeButton("area", false)}
      </div>
      <p className={result ? "rgl-measure__result" : "rgl-muted"} aria-live="polite">
        {result ?? `Click the map to add points${mode === "area" ? " (three or more)" : ""}.`}
      </p>
      <div className="rgl-field">
        <label htmlFor={unitsId}>Units</label>
        <select id={unitsId} value={units} onChange={(e) => setUnits(e.target.value as "metric" | "imperial")}>
          <option value="metric">Metric</option>
          <option value="imperial">Imperial</option>
        </select>
      </div>
      <div className="rgl-measure__actions">
        <button type="button" className="rgl-button rgl-button--quiet" onClick={() => setPoints([])} disabled={points.length === 0}>
          <span className="rgl-trim">Clear</span>
        </button>
        <button type="button" className="rgl-button" onClick={done}>
          <span className="rgl-trim">Done</span>
        </button>
      </div>
    </div>
  );
}
