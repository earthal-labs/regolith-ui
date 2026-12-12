import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CatalogExplorerApp,
  CatalogLayers,
  CatalogTimeSlider,
  Legend,
  Map,
  MapOverlay,
  PortolanProvider,
  LayerList,
  usePortolan,
  type Symbology,
} from "../../src";
import { useEffect } from "react";
import { TS_CATALOG_URL } from "../catalog";
import { needsCatalog } from "../support/needsCatalog";

const meta = { title: "Map/Animated and wind layers", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Applies a symbology once the catalog is in, as a person would in the Symbology panel. */
function StartWith({ styles }: { styles: Record<string, Symbology> }) {
  const { status, setSymbology } = usePortolan();
  useEffect(() => {
    if (status === "ready") for (const [id, s] of Object.entries(styles)) setSymbology(id, s);
  }, [status, styles, setSymbology]);
  return null;
}

const windByTemperature: Record<string, Symbology> = { wind: { type: "stretch", wind: { streaks: "layer", layer: "grid-temp" } } };

/**
 * A national raster loop: a collection marked `regolith:animate` with `regolith:zoom` {"max": 6} plays on its own when
 * zoomed out, blending smoothly between hours, and fades out as you zoom in to the county table (`regolith:zoom` {"min": 5.2}).
 */
export const NationalLoop: Story = {
  render: () => needsCatalog(() => <CatalogExplorerApp catalogUrl={TS_CATALOG_URL!} initialVisible={["forecast", "grid-temp"]} syncUrl={false} />),
};

/**
 * Wind as flowing streaks: a collection with `regolith:wind` and `style: "overlay"` (u and v in one COG per hour) draws
 * white particles carried by the wind, here over temperature. The streaks keep flowing while the time is paused.
 * `links` puts the portal's top bar on the map, so the two pages share one header.
 */
export const WindFlow: Story = {
  render: () =>
    needsCatalog(() => (
      <CatalogExplorerApp
        catalogUrl={TS_CATALOG_URL!}
        initialVisible={["grid-temp", "wind"]}
        syncUrl={false}
        links={[
          { label: "Datasets", href: "#" },
          { label: "Map", href: "#", current: true },
        ]}
      />
    )),
};

/** The same wind streaks over gusts, which are their own animated layer: switch either off in Layers. */
export const WindOverGusts: Story = {
  render: () => needsCatalog(() => <CatalogExplorerApp catalogUrl={TS_CATALOG_URL!} initialVisible={["gust", "wind"]} syncUrl={false} />),
};

/**
 * Wind streaks coloured by temperature where each one is (Layers, ⋯, Symbology, Streak colour: Another layer), with the
 * temperature layer itself off. Its own symbology sets the streak colours, so restyling it recolours the streaks too.
 */
export const WindColouredByTemperature: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!} initialVisible={["wind"]}>
        <StartWith styles={windByTemperature} />
        <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", height: "100vh", fontFamily: "system-ui, sans-serif" }}>
          <aside style={{ overflow: "auto", padding: 12, background: "#e4e8ee", display: "grid", gap: 12, alignContent: "start" }}>
            <LayerList />
            <Legend />
          </aside>
          <main style={{ position: "relative" }}>
            <Map bounds={[-125, 24, -66, 50]}>
              <CatalogLayers />
            </Map>
            <MapOverlay position="bottom-left">
              <CatalogTimeSlider />
            </MapOverlay>
          </main>
        </div>
      </PortolanProvider>
    )),
};
