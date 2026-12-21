import { ExternalLink } from "lucide-react";
import { useMemo, type ReactElement } from "react";
import type { BBox } from "../catalog/types";
import { safeHref } from "../catalog/url";
import { FeatureInfo } from "../components/FeatureInfo";
import { CatalogLayers } from "../components/layers";
import { MapLegend } from "../components/Legend";
import { Map } from "../components/Map";
import { MapProblems } from "../components/MapProblems";
import { usePortolan } from "../context/PortolanContext";
import { MapOverlay } from "../layout/MapOverlay";
import { parseEmbedHash } from "../tools/embed";
import { UrlStateSync } from "../tools/ShareLink";
import { AppProviders, type AppBaseProps } from "./AppFrame";
import { ButtonLink } from "../ui/Button";
import { useT } from "../i18n/I18n";

export interface EmbedMapAppProps extends Omit<AppBaseProps, "subtitle" | "logo" | "refresh" | "webMaps"> {
  /** Layers shown when the URL names none, bottom first. Default: the catalog's own opening layers. */
  layers?: string[];
  /** Fit to these bounds when the URL has no view. */
  bounds?: BBox;
  /** Show the legend (default true). `#legend=0` in the URL turns it off. */
  legend?: boolean;
  /** A link to the full map, shown in the corner. Opens in a new tab. */
  openUrl?: string;
  /** Click a feature for its details (default true). */
  featureInfo?: boolean;
}

function Inner({ bounds, legend, openUrl, featureInfo, title }: Pick<EmbedMapAppProps, "bounds" | "legend" | "openUrl" | "featureInfo" | "title">) {
  const t = useT();
  const { catalog } = usePortolan();
  const fromUrl = useMemo(() => (typeof location === "undefined" ? { legend: true } : parseEmbedHash(location.hash)), []);
  const showLegend = legend !== false && fromUrl.legend !== false;
  const href = safeHref(openUrl);
  return (
    <div className="rgl-embed">
      {/* The host page names the frame; this names the document inside it. */}
      <h1 className="rgl-visually-hidden">{title ?? catalog?.title ?? t("map.label")}</h1>
      <UrlStateSync />
      <Map
        label={typeof title === "string" ? title : t("map.label")}
        bounds={bounds}
        controls={{ fullscreen: true }}
        // Page scrolling passes over the map; two fingers (or Ctrl + scroll) move it.
        options={{ cooperativeGestures: true }}
      >
        <CatalogLayers />
        <MapProblems />
        {featureInfo !== false ? <FeatureInfo /> : null}
        {showLegend ? <MapLegend /> : null}
        {href ? (
          <MapOverlay position="bottom-right" card={false}>
            <ButtonLink className="rgl-embed__open" href={href} external icon={<ExternalLink size={16} aria-hidden="true" />}>
              {t("app.openFullMap")}
            </ButtonLink>
          </MapOverlay>
        ) : null}
      </Map>
    </div>
  );
}

/**
 * A bare map for other sites to show in an iframe: the layers, a legend and a link to the full map, with no header.
 * It opens on the view in its URL (`#map=...&layers=...&time=...`, as `EmbedButton` writes it). Page scrolling passes
 * over it, so it never traps a reader scrolling the host page.
 */
export function EmbedMapApp({ layers, bounds, legend = true, openUrl, featureInfo = true, title, ...data }: EmbedMapAppProps): ReactElement {
  return (
    <AppProviders {...data} initialVisible={layers}>
      <Inner bounds={bounds} legend={legend} openUrl={openUrl} featureInfo={featureInfo} title={title} />
    </AppProviders>
  );
}
