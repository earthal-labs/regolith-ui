import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogLayers, Legend, Map, MapOverlay, PortolanProvider } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Layout/MapOverlay", component: MapOverlay, tags: ["autodocs"], parameters: { layout: "fullscreen" } } satisfies Meta<typeof MapOverlay>;
export default meta;
type Story = StoryObj<typeof meta>;

/** MapOverlay puts content in a map corner, stacked with MapLibre's own controls. */
export const Playground: Story = {
  args: { children: null },
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={["boundaries/us-counties"]}>
      <div style={{ height: "100vh" }}>
        <Map label="Map">
          <CatalogLayers />
          <MapOverlay position="top-left">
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
