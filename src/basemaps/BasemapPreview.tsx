import * as maplibregl from "maplibre-gl";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { BasemapSpec } from "../catalog/basemaps";
import type { BBox } from "../catalog/types";
import { registerProtocols } from "../protocols";
import { useT } from "../i18n/I18n";
import { basemapOption, resolveBasemapStyle, useBasemaps } from "./BasemapContext";

export interface BasemapPreviewProps {
  /** The basemap to show. */
  spec: BasemapSpec;
  /** Where to look. Default: the whole world. */
  bbox?: BBox;
  /** Whether outside fonts and icons may be used. Default: the app's setting. */
  allowOnline?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A small live map of one basemap, on its own (not the app's map), to check an address before saving it. Shows a
 * plain message when the basemap can't be loaded.
 */
export function BasemapPreview({ spec, bbox, allowOnline, className }: BasemapPreviewProps): ReactElement {
  const t = useT();
  const setting = useBasemaps();
  const online = allowOnline ?? setting?.allowOnline ?? true;
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(spec);
  useEffect(() => {
    if (!box.current) return;
    registerProtocols();
    setFailed(false);
    let map: maplibregl.Map | null = null;
    let live = true;
    resolveBasemapStyle(basemapOption(spec, { lang: t.locale, allowOnline: online }))
      .then((style) => {
        if (!live || !box.current) return;
        map = new maplibregl.Map({
          container: box.current,
          style: style ?? { version: 8, sources: {}, layers: [] },
          ...(bbox ? { bounds: bbox as [number, number, number, number], fitBoundsOptions: { padding: 8 } } : { center: [0, 20], zoom: 1 }),
          attributionControl: { compact: true },
          interactive: true,
          transformRequest: setting?.guard(undefined),
        });
        // An error before the first quiet moment (the style, its file or the first tiles) means the basemap can't be shown.
        let settled = false;
        map.once("idle", () => (settled = true));
        map.on("error", () => live && !settled && setFailed(true));
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      map?.remove();
    };
    // Rebuilt when the basemap's content changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, online, t.locale]);
  return (
    <div className={["rgl-basemappreview", className].filter(Boolean).join(" ")}>
      <div ref={box} className="rgl-basemappreview__map" role="img" aria-label={t("basemaps.previewOf", { title: spec.title || spec.url })} />
      {failed ? <p className="rgl-basemappreview__note rgl-muted">{t("basemaps.previewFailed")}</p> : null}
    </div>
  );
}
