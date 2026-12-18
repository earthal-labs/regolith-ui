import { useEffect, useMemo, useState, type ReactElement } from "react";
import { zoomToBBox } from "../catalog/geo";
import type { BBox } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { Combobox } from "../ui/Combobox";
import { PLACE_ZOOM, photonGeocoder, type Geocoder, type PlaceResult } from "./geocoder";
import { useT } from "../i18n/I18n";

export interface PlaceSearchProps {
  /** The geocoding service. Default Photon's public instance (OpenStreetMap data); queries are sent there. */
  geocoder?: Geocoder;
  /** Bias results towards the map's current centre. Default true. */
  biasToView?: boolean;
  /** Only find places inside this box: [west, south, east, north]. */
  bounds?: BBox;
  /** Visible label. Default "Find a place". */
  label?: string;
  /** Hint text in the empty box. Default "Address or place". */
  placeholder?: string;
  /** Characters typed before searching. Default 3. */
  minLength?: number;
  /** Most results listed. Default 6. */
  maxResults?: number;
  /** Wait this long after typing stops before searching, in ms. Default 250. */
  debounce?: number;
  /** Move the map to the chosen place. Default true. */
  zoomOnSelect?: boolean;
  /** Called with the chosen place (the map goes there first, unless `zoomOnSelect` is false). */
  onSelect?: (place: PlaceResult) => void;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

type Status = "idle" | "searching" | "done" | "error";

/** Move a map to a place: fit its extent when it has one, otherwise fly in to a zoom that suits its kind. */
export function goToPlace(
  map: { flyTo: (o: { center: [number, number]; zoom: number }) => unknown } & Parameters<typeof zoomToBBox>[0],
  place: PlaceResult,
): void {
  const zoom = PLACE_ZOOM[place.kind ?? ""] ?? 14;
  if (place.bbox && place.bbox[0] < place.bbox[2] && place.bbox[1] < place.bbox[3]) zoomToBBox(map, place.bbox, { padding: 48, maxZoom: zoom });
  else map?.flyTo({ center: place.point, zoom });
}

/** "Go to an address or place" (a WAI-ARIA combobox) with a pluggable geocoder. Picking a result moves the map there. */
export function PlaceSearch({
  geocoder,
  biasToView = true,
  bounds,
  label: labelGiven,
  placeholder: placeholderGiven,
  minLength = 3,
  maxResults = 6,
  debounce = 250,
  zoomOnSelect = true,
  onSelect,
  className,
}: PlaceSearchProps): ReactElement {
  const { map } = usePortolan();
  const t = useT();
  const label = labelGiven ?? t("places.label");
  const placeholder = placeholderGiven ?? t("places.placeholder");
  const service = useMemo(() => geocoder ?? photonGeocoder(), [geocoder]);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const boundsKey = bounds?.join(",");

  useEffect(() => {
    const q = query.trim();
    if (q.length < minLength || q === picked) {
      setResults([]);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    setStatus("searching");
    const handle = setTimeout(() => {
      const c = biasToView && map ? map.getCenter() : null;
      service
        .search(q, { near: c ? [c.lng, c.lat] : undefined, bbox: bounds, limit: maxResults, signal: controller.signal })
        .then((r) => {
          setResults(r.slice(0, maxResults));
          setStatus("done");
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setResults([]);
          setStatus("error");
        });
    }, debounce);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
    // bounds is compared by value through boundsKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, picked, minLength, maxResults, debounce, biasToView, boundsKey, service, map]);

  const choose = (place: PlaceResult) => {
    setPicked(place.name);
    setQuery(place.name);
    if (zoomOnSelect && map) goToPlace(map, place);
    onSelect?.(place);
  };

  const short = query.trim().length < minLength;
  const emptyText = short
    ? t("places.typeMore", { n: minLength })
    : status === "searching"
      ? t("places.searching")
      : status === "error"
        ? t("places.unavailable")
        : t("places.none");
  return (
    <Combobox
      className={className}
      label={label}
      placeholder={placeholder}
      query={query}
      onQueryChange={(q) => {
        setQuery(q);
        setPicked(null);
      }}
      options={results.map((r) => ({ key: r.id, title: r.name, detail: r.detail }))}
      onChoose={(i) => choose(results[i]!)}
      emptyText={emptyText}
      statusText={status === "done" ? undefined : ""}
      footer={results.length > 0 ? service.attribution : undefined}
    />
  );
}
