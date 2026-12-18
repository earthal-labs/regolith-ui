import type { StyleSpecification } from "maplibre-gl";

/** A basemap's style: a URL, a style object, null for none, or a function that loads one when it is first shown. */
export type BasemapStyle = string | StyleSpecification | null | (() => Promise<string | StyleSpecification>);

export interface BasemapOption {
  id: string;
  title: string;
  /** Style URL or object, null for no basemap, or a function that loads the style when it is first shown. */
  style: BasemapStyle;
  /** A colour or image URL for the preview swatch. */
  preview?: string;
  /** Served by an outside service. Hidden, with its requests refused, when online basemaps are off. */
  online?: boolean;
}

/** OpenFreeMap's free styles (OpenStreetMap data, no key), plus none. The gallery shows their titles in the interface language. */
export const DEFAULT_BASEMAPS: BasemapOption[] = [
  // i18n: an English default; BasemapGallery translates it.
  {
    id: "positron",
    title: "Light",
    style: "https://tiles.openfreemap.org/styles/positron",
    online: true,
    preview: "linear-gradient(135deg, #f2f3f0 0 60%, #d7dde3 60%)",
  },
  {
    id: "liberty",
    // i18n: an English default; BasemapGallery translates it.
    title: "Streets",
    style: "https://tiles.openfreemap.org/styles/liberty",
    online: true,
    preview: "linear-gradient(135deg, #f8f4ec 0 45%, #b9d3a5 45% 70%, #a9cbe8 70%)",
  },
  {
    id: "bright",
    // i18n: an English default; BasemapGallery translates it.
    title: "Bright",
    style: "https://tiles.openfreemap.org/styles/bright",
    online: true,
    preview: "linear-gradient(135deg, #f5f0e6 0 50%, #fdd37e 50% 62%, #9ccae8 62%)",
  },
  // i18n: an English default; BasemapGallery translates it.
  { id: "none", title: "None", style: null, preview: "#eef1f5" },
];
