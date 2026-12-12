import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogLayers, CatalogTimeSlider, Map, MapOverlay, PointForecast, PortolanProvider, Shell } from "../../src";
import { TS_CATALOG_URL } from "../catalog";
import { needsCatalog } from "../support/needsCatalog";

const meta = { title: "Map/PointForecast", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `<PointForecast>`: click anywhere for every forecast layer at that spot, through the whole run. The dashed line is the
 * slider's time; click the chart, or a time under "All values", to show that time on the map.
 */
export const ClickTheMap: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!} initialVisible={["grid-temp", "gust"]}>
        <Shell bottom={<CatalogTimeSlider />}>
          <Map label="Forecast map" bounds={[-125, 24, -66.5, 49.6]}>
            <CatalogLayers />
            <MapOverlay position="top-left">
              <PointForecast />
            </MapOverlay>
          </Map>
        </Shell>
      </PortolanProvider>
    )),
};

/** Opened on a place, without a click: pass `point`. Here Denver, reading temperature, gusts and the coarse grid. */
export const AtAPlace: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!} initialVisible={["grid-temp"]}>
        <Shell bottom={<CatalogTimeSlider />}>
          <Map label="Forecast map" bounds={[-125, 24, -66.5, 49.6]}>
            <CatalogLayers />
            <MapOverlay position="top-left">
              <PointForecast point={[-104.99, 39.74]} collectionIds={["grid-temp", "gust", "grid-temp-coarse"]} heading="Denver" />
            </MapOverlay>
          </Map>
        </Shell>
      </PortolanProvider>
    )),
};
