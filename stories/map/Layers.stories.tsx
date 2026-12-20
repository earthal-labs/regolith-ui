import type { Meta, StoryObj } from "@storybook/react-vite";
import { Download, Layers } from "lucide-react";
import { ActionPanels, CatalogBrowser, CatalogLayers, DownloadPanel, FeatureInfo, Map, MapLegend, PortolanProvider, Shell } from "../../src";
import { CATALOG_URL, US_VIEW } from "../catalog";

/**
 * Every component together: the "catalog URL in, map out" case, in a few lines of JSX. `Shell` and `ActionPanels` keep
 * the map full screen; the catalog and downloads open as panels beside it (sheets on a phone), and the legend folds into the map.
 */
function Explorer({ catalogUrl, initialVisible, bounds }: { catalogUrl: string; initialVisible: string[]; bounds?: [number, number, number, number] }) {
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={initialVisible} view={US_VIEW}>
      <Shell
        start={
          <ActionPanels
            label="Map tools"
            items={[
              { id: "data", label: "Data", icon: Layers, content: <CatalogBrowser headingLevel={3} /> },
              { id: "downloads", label: "Downloads", icon: Download, content: <DownloadPanel /> },
            ]}
          />
        }
      >
        <Map label="Catalog map" bounds={bounds}>
          <CatalogLayers />
          <FeatureInfo />
          <MapLegend />
        </Map>
      </Shell>
    </PortolanProvider>
  );
}

const meta = {
  title: "Map/Layers",
  component: Explorer,
  parameters: { layout: "fullscreen" },
  args: { catalogUrl: CATALOG_URL, initialVisible: ["boundaries/us-counties"] },
} satisfies Meta<typeof Explorer>;
export default meta;

export const ReferenceCatalog: StoryObj<typeof meta> = {};
export const RasterScenes: StoryObj<typeof meta> = {
  args: { initialVisible: ["raster/sample-scenes"], bounds: [-78.9, 23.6, -76.6, 25.5] },
};
export const PointsFromGeoParquet: StoryObj<typeof meta> = { args: { initialVisible: ["reference/natural-earth-populated-places"] } };
