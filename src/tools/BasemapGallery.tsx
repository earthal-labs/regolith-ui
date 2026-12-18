import type { ReactElement } from "react";

export { DEFAULT_BASEMAPS, type BasemapOption, type BasemapStyle } from "./basemapOptions";
import { PanelBox } from "../layout/Panel";
import { SwatchPicker } from "../ui/SwatchPicker";
import { usePortolan } from "../context/PortolanContext";
import { DEFAULT_BASEMAPS, type BasemapOption } from "./basemapOptions";
import { resolveBasemapStyle, useBasemaps } from "../basemaps/BasemapContext";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

const BUILT_IN: Record<string, MessageKey> = { positron: "basemap.light", liberty: "basemap.streets", bright: "basemap.bright", none: "basemap.none" };

export interface BasemapGalleryProps {
  /** Basemaps to offer. Default: the app's basemap setting (`BasemapProvider`), else `DEFAULT_BASEMAPS`. */
  options?: BasemapOption[];
  /** Id of the option selected at start. Default: the app's default basemap, else the first. */
  defaultValue?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Choose the basemap under the data. Data layers, filters and opacity carry over. */
export function BasemapGallery({ options: given, defaultValue, className }: BasemapGalleryProps): ReactElement {
  const { basemap, basemapId, setBasemap } = usePortolan();
  const setting = useBasemaps();
  const t = useT();
  const options = given ?? setting?.options ?? DEFAULT_BASEMAPS;
  const current =
    (basemapId && options.some((o) => o.id === basemapId) ? basemapId : undefined) ??
    options.find((o) => basemap !== undefined && o.style === basemap)?.id ??
    defaultValue ??
    setting?.defaultId ??
    options[0]?.id;
  return (
    <PanelBox className={["rgl-basemaps", className].filter(Boolean).join(" ")}>
      <SwatchPicker
        label={t("basemap.label")}
        hideLabel
        value={current}
        onChange={(id) => {
          const o = options.find((x) => x.id === id);
          if (!o) return;
          void resolveBasemapStyle(o).then(
            (style) => setBasemap(style, o.id),
            (e: unknown) => console.warn("[regolith-ui] basemap failed to load.", e),
          );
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
