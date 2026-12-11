import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactElement, ReactNode } from "react";
import { CatalogTimeSlider, CompareMaps, HoverInfo, Legend, MapOverlay, Notice, PortolanProvider, Shell } from "../src";
import { CATALOG_URL, TS_CATALOG_URL } from "./catalog";

const meta = { title: "Compare", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const US: [number, number, number, number] = [-125, 24, -66.5, 49.6];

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
 * `<CompareMaps>`: the same forecast at two resolutions. Drag the divider (or focus it and use the arrow keys); both maps
 * pan and zoom together, and the one time slider plays both.
 */
export const CoarseAndSharpened: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!}>
        <Shell bottom={<CatalogTimeSlider />}>
          <CompareMaps
            left={{ layers: ["grid-temp-coarse"], label: "Coarse" }}
            right={{ layers: ["grid-temp"], label: "Sharpened" }}
            choices={[]}
            bounds={US}
            overlay={(side) =>
              side === "right" ? (
                <MapOverlay position="bottom-right">
                  <Legend />
                </MapOverlay>
              ) : null
            }
          />
        </Shell>
      </PortolanProvider>
    )),
};

/** Side by side, with a layer picker on each side: any two layers in the catalog, here temperature against gusts. */
export const SideBySide: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!}>
        <Shell bottom={<CatalogTimeSlider />}>
          <CompareMaps mode="side-by-side" left={{ layers: ["grid-temp"] }} right={{ layers: ["gust"] }} bounds={US} />
        </Shell>
      </PortolanProvider>
    )),
};

/** Vector layers too: counties on one side, countries on the other. Hover either map for names. */
export const TwoVectorLayers: Story = {
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL}>
      <div style={{ height: "100vh" }}>
        <CompareMaps
          left={{ layers: ["boundaries/us-counties"] }}
          right={{ layers: ["reference/natural-earth-countries"] }}
          position={40}
          bounds={US}
          overlay={() => <HoverInfo />}
        />
      </div>
    </PortolanProvider>
  ),
};
