import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogLayers, Legend, Map, MapOverlay, PortolanProvider } from "../../src";
import { LayoutList } from "lucide-react";
import { CATALOG_URL, US_VIEW } from "../catalog";

const meta = { title: "Layout/MapOverlay", component: MapOverlay, tags: ["autodocs"], parameters: { layout: "fullscreen" } } satisfies Meta<typeof MapOverlay>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * MapOverlay puts content in a map corner, stacked with MapLibre's own controls. Give it a `label` and the card folds to
 * a small button: phones start folded, so the card never covers the map. `MapLegend` is the legend made this way.
 */
export const Playground: Story = {
  args: { children: null },
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={["boundaries/us-counties"]} view={US_VIEW}>
      <div style={{ height: "100vh" }}>
        <Map label="Map">
          <CatalogLayers />
          <MapOverlay position="top-left" label="Legend" icon={<LayoutList size={16} aria-hidden="true" />}>
            <Legend headingLevel={2} />
          </MapOverlay>
          <MapOverlay position="bottom-right">
            <span>Bottom right</span>
          </MapOverlay>
        </Map>
      </div>
    </PortolanProvider>
  ),
};
