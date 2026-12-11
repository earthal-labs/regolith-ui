import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactElement, ReactNode } from "react";
import { CatalogLayers, CatalogTimeSlider, Map, MapOverlay, Notice, PointForecast, PortolanProvider, Shell } from "../src";
import { TS_CATALOG_URL } from "./catalog";

const meta = { title: "Point forecast", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const needsCatalog = (children: () => ReactNode): ReactElement =>
  TS_CATALOG_URL ? (
    <>{children()}</>
  ) : (
    <div style={{ padding: "1rem", maxWidth: "40rem" }}>
      <Notice kind="info" title="Needs a dated catalog">
        Set STORYBOOK_TS_CATALOG_URL to a Portolan catalog with time-stepped items to see this story.
      </Notice>
    </div>
  );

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
