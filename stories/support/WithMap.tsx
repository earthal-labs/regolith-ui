import type { ComponentType, ReactNode } from "react";
import { CatalogLayers, FeatureInfo, Map, PortolanProvider, Shell } from "../../src";
import { CATALOG_URL } from "../catalog";

/**
 * A tool panel beside a live map, so each story shows the tool doing its job. Built from `Shell`, like the templates:
 * on a phone the map keeps the screen and the tool opens as a sheet from the tab bar under it.
 */
export function WithMap({
  visible,
  side,
  label = "Tools",
  icon,
  bottom,
  bottomLabel,
  bounds,
  catalogUrl = CATALOG_URL,
  children,
}: {
  visible: string[];
  side: ReactNode;
  /** The tool's name, on its phone tab. */
  label?: string;
  icon?: ComponentType<{ size?: number; "aria-hidden"?: boolean | "true" }>;
  bottom?: ReactNode;
  /** Name of the bottom strip: a phone opens it as a sheet. Leave it out for a time slider, which stays under the map. */
  bottomLabel?: string;
  bounds?: [number, number, number, number];
  /** Another catalog than the reference one, such as the dated demo catalog. */
  catalogUrl?: string;
  /** Extra pieces inside the provider, outside the layout (start-up settings and the like). */
  children?: ReactNode;
}) {
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={visible}>
      {children}
      <style>{`
        .tool-demo__side { inline-size: min(340px, 35vw); overflow: auto; padding: 12px; display: grid; grid-auto-rows: max-content; gap: 12px; align-content: start; background: var(--rgl-surface); }
        @media (max-width: 720px) { .tool-demo__side { inline-size: auto; overflow: visible; padding-block-start: 2.75rem; } }
      `}</style>
      <Shell start={<div className="tool-demo__side">{side}</div>} startLabel={label} startIcon={icon} bottom={bottom} bottomLabel={bottomLabel}>
        <Map label="Map" bounds={bounds}>
          <CatalogLayers />
          <FeatureInfo />
        </Map>
      </Shell>
    </PortolanProvider>
  );
}
