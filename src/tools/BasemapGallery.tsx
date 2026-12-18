import type { ReactElement } from "react";
import { PanelBox } from "../layout/Panel";
import { SwatchPicker } from "../ui/SwatchPicker";
import type { StyleSpecification } from "maplibre-gl";
import { usePortolan } from "../context/PortolanContext";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

export interface BasemapOption {
  id: string;
  title: string;
  /** Style URL or object; null for no basemap. */
  style: string | StyleSpecification | null;
  /** A colour or image URL for the preview swatch. */
  preview?: string;
}

/** OpenFreeMap's free styles (OpenStreetMap data, no key), plus none. The gallery shows their titles in the interface language. */
export const DEFAULT_BASEMAPS: BasemapOption[] = [
  // i18n: an English default; BasemapGallery translates it.
  { id: "positron", title: "Light", style: "https://tiles.openfreemap.org/styles/positron", preview: "linear-gradient(135deg, #f2f3f0 0 60%, #d7dde3 60%)" },
  {
    id: "liberty",
    // i18n: an English default; BasemapGallery translates it.
    title: "Streets",
    style: "https://tiles.openfreemap.org/styles/liberty",
    preview: "linear-gradient(135deg, #f8f4ec 0 45%, #b9d3a5 45% 70%, #a9cbe8 70%)",
  },
  {
    id: "bright",
    // i18n: an English default; BasemapGallery translates it.
    title: "Bright",
    style: "https://tiles.openfreemap.org/styles/bright",
    preview: "linear-gradient(135deg, #f5f0e6 0 50%, #fdd37e 50% 62%, #9ccae8 62%)",
  },
  // i18n: an English default; BasemapGallery translates it.
  { id: "none", title: "None", style: null, preview: "#eef1f5" },
];

const BUILT_IN: Record<string, MessageKey> = { positron: "basemap.light", liberty: "basemap.streets", bright: "basemap.bright", none: "basemap.none" };

export interface BasemapGalleryProps {
  /** Basemaps to offer. Default `DEFAULT_BASEMAPS`. */
  options?: BasemapOption[];
  /** Id of the option selected at start. Default: the first. */
  defaultValue?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Choose the basemap under the data. Data layers, filters and opacity carry over. */
export function BasemapGallery({ options = DEFAULT_BASEMAPS, defaultValue, className }: BasemapGalleryProps): ReactElement {
  const { basemap, setBasemap } = usePortolan();
  const t = useT();
  const current = options.find((o) => o.style === basemap)?.id ?? defaultValue ?? options[0]?.id;
  return (
    <PanelBox className={["rgl-basemaps", className].filter(Boolean).join(" ")}>
      <SwatchPicker
        label={t("basemap.label")}
        hideLabel
        value={current}
        onChange={(id) => {
          const o = options.find((x) => x.id === id);
          if (o) setBasemap(o.style);
        }}
        options={options.map((o) => ({
          value: o.id,
          label: BUILT_IN[o.id] && DEFAULT_BASEMAPS.some((d) => d.id === o.id && d.title === o.title) ? t(BUILT_IN[o.id]!) : o.title,
          swatch: (o.preview?.includes("://") ? `center / cover url(${o.preview})` : o.preview) ?? "var(--rgl-surface)",
        }))}
      />
    </PanelBox>
  );
}
