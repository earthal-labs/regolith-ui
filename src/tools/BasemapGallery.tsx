import type { StyleSpecification } from "maplibre-gl";
import { useId } from "react";
import { usePortolan } from "../context/PortolanContext";

export interface BasemapOption {
  id: string;
  title: string;
  /** Style URL or object; null for no basemap. */
  style: string | StyleSpecification | null;
  /** A colour or image URL for the preview swatch. */
  preview?: string;
}

/** OpenFreeMap's free styles (OpenStreetMap data, no key), plus none. */
export const DEFAULT_BASEMAPS: BasemapOption[] = [
  { id: "positron", title: "Light", style: "https://tiles.openfreemap.org/styles/positron", preview: "linear-gradient(135deg, #f2f3f0 0 60%, #d7dde3 60%)" },
  {
    id: "liberty",
    title: "Streets",
    style: "https://tiles.openfreemap.org/styles/liberty",
    preview: "linear-gradient(135deg, #f8f4ec 0 45%, #b9d3a5 45% 70%, #a9cbe8 70%)",
  },
  {
    id: "bright",
    title: "Bright",
    style: "https://tiles.openfreemap.org/styles/bright",
    preview: "linear-gradient(135deg, #f5f0e6 0 50%, #fdd37e 50% 62%, #9ccae8 62%)",
  },
  { id: "none", title: "None", style: null, preview: "#eef1f5" },
];

export interface BasemapGalleryProps {
  options?: BasemapOption[];
  /** Id of the option selected at start. Default: the first. */
  defaultValue?: string;
  className?: string;
}

/** Choose the basemap under the data. Data layers, filters and opacity carry over. */
export function BasemapGallery({ options = DEFAULT_BASEMAPS, defaultValue, className }: BasemapGalleryProps) {
  const { basemap, setBasemap } = usePortolan();
  const name = useId();
  const current = options.find((o) => o.style === basemap)?.id ?? defaultValue ?? options[0]?.id;
  return (
    <fieldset className={["rgl-panel rgl-basemaps", className].filter(Boolean).join(" ")}>
      <legend className="rgl-visually-hidden">Basemap</legend>
      <div className="rgl-basemaps__grid">
        {options.map((o) => (
          <label key={o.id} className="rgl-basemap">
            <input type="radio" name={name} value={o.id} checked={current === o.id} onChange={() => setBasemap(o.style)} />
            <span
              className="rgl-basemap__preview"
              style={{ background: o.preview?.includes("://") ? `center / cover url(${o.preview})` : o.preview }}
              aria-hidden="true"
            />
            <span className="rgl-basemap__title">{o.title}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
