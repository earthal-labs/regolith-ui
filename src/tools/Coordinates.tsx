import { useEffect, useState } from "react";
import { formatLngLat } from "../catalog/geo";
import { usePortolan } from "../context/PortolanContext";

export interface CoordinatesProps {
  /** Decimal places shown. Default 4. */
  digits?: number;
  /** Show the zoom level too. Default true. */
  showZoom?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** The pointer's longitude and latitude (and the zoom), for a corner of the map. */
export function Coordinates({ digits = 4, showZoom = true, className }: CoordinatesProps) {
  const { map } = usePortolan();
  const [pos, setPos] = useState<{ lng: number; lat: number } | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);

  useEffect(() => {
    if (!map) return;
    const onMove = (e: { lngLat: { lng: number; lat: number } }) => setPos({ lng: e.lngLat.lng, lat: e.lngLat.lat });
    const onZoom = () => setZoom(map.getZoom());
    const onLeave = () => setPos(null);
    onZoom();
    map.on("mousemove", onMove);
    map.on("zoomend", onZoom);
    map.getCanvas().addEventListener("mouseleave", onLeave);
    return () => {
      map.off("mousemove", onMove);
      map.off("zoomend", onZoom);
      map.getCanvas().removeEventListener("mouseleave", onLeave);
    };
  }, [map]);

  const center = map?.getCenter();
  const shown = pos ?? (center ? { lng: center.lng, lat: center.lat } : null);
  return (
    <div className={["rgl-coords", className].filter(Boolean).join(" ")} aria-hidden="true">
      {shown ? formatLngLat(shown.lng, shown.lat, digits) : "—"}
      {showZoom && zoom !== null ? <span className="rgl-coords__zoom">z{zoom.toFixed(1)}</span> : null}
    </div>
  );
}
