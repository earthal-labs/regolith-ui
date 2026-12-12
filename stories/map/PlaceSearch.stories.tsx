import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogLayers, FeatureInfo, Legend, Map, MapOverlay, PlaceSearch, PortolanProvider, Shell, type Geocoder } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Map/PlaceSearch", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A geocoder that searches a fixed list: how to plug in any service. The default is Photon (OpenStreetMap). */
const demoGeocoder: Geocoder = {
  attribution: "Demo places",
  async search(query) {
    const places = [
      { id: "olympia", name: "Olympia", detail: "Washington, United States", kind: "city", point: [-122.9007, 47.0379] as [number, number] },
      {
        id: "wa",
        name: "Washington",
        detail: "United States",
        kind: "state",
        point: [-120.5, 47.4] as [number, number],
        bbox: [-124.8, 45.5, -116.9, 49] as [number, number, number, number],
      },
      { id: "amsterdam", name: "Amsterdam", detail: "North Holland, Netherlands", kind: "city", point: [4.9041, 52.3676] as [number, number] },
    ];
    return places.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  },
};

/** `PlaceSearch`: go to an address or place. Shown here with a demo geocoder; omit `geocoder` for Photon. */
export const PlaceSearchStory: Story = {
  name: "Place search",
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL}>
      <Shell
        start={
          <div style={{ padding: "0.75rem" }}>
            <PlaceSearch geocoder={demoGeocoder} />
          </div>
        }
      >
        <Map label="Map">
          <CatalogLayers />
          <FeatureInfo />
          <MapOverlay position="top-right">
            <Legend headingLevel={2} />
          </MapOverlay>
        </Map>
      </Shell>
    </PortolanProvider>
  ),
};
