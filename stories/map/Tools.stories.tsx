import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BasemapGallery,
  Bookmarks,
  Coordinates,
  DownloadPanel,
  ExportImage,
  FeatureFilter,
  LayerList,
  Legend,
  MapOverlay,
  Measure,
  Panel,
  ShareButton,
  PortolanProvider,
} from "../../src";
import { WithMap } from "../support/WithMap";
import type { ReactNode } from "react";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Map/Tools", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const counties = ["reference/natural-earth-countries", "boundaries/us-counties"];

function CoordinatesOverlay() {
  return (
    <MapOverlay position="bottom-right" card={false}>
      <Coordinates />
    </MapOverlay>
  );
}

/** Reorder, hide, change opacity and remove the layers on the map. */
export const LayerListStory: Story = {
  name: "LayerList",
  render: () => (
    <WithMap
      label="Layers"
      visible={counties}
      side={
        <Panel heading="Layers">
          <LayerList />
        </Panel>
      }
    />
  ),
};

/** Swap the basemap; data layers, filters and opacity carry over. */
export const BasemapGalleryStory: Story = {
  name: "BasemapGallery",
  render: () => (
    <WithMap
      label="Basemap"
      visible={["boundaries/us-counties"]}
      side={
        <Panel heading="Basemap">
          <BasemapGallery />
        </Panel>
      }
    />
  ),
};

/** Measure, bookmarks, export, share and coordinates together. */
export const MapTools: Story = {
  render: () => (
    <WithMap
      label="Tools"
      visible={["boundaries/us-counties"]}
      side={
        <>
          <Panel heading="Measure">
            <Measure units="imperial" />
          </Panel>
          <Panel heading="Bookmarks">
            <Bookmarks bookmarks={[{ name: "Washington State", bbox: [-124.8, 45.5, -116.9, 49] }]} />
          </Panel>
          <Panel heading="Export and share">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <ExportImage />
              <ShareButton />
            </div>
          </Panel>
          <CoordinatesOverlay />
        </>
      }
    />
  ),
};

/** Every widget with nothing on the map: each says what it is for and how to fill it, instead of an empty box. */
export const EmptyWidgets: Story = {
  name: "Empty states",
  render: () => (
    <WithMap
      label="Widgets"
      visible={[]}
      side={
        <>
          <Panel heading="Layers">
            <LayerList />
          </Panel>
          <Panel heading="Legend">
            <Legend headingLevel={3} />
          </Panel>
          <Panel heading="Filter">
            <FeatureFilter />
          </Panel>
          <Panel heading="Bookmarks">
            <Bookmarks storageKey="story-empty-bookmarks" />
          </Panel>
          <Panel heading="Download">
            <DownloadPanel />
          </Panel>
        </>
      }
    />
  ),
};

const Provider = ({ children, visible = [] }: { children: ReactNode; visible?: string[] }) => (
  <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={visible}>
    {children}
  </PortolanProvider>
);

/** The files behind what's on the map. Pass `collectionIds="all"` to list every collection in view. */
export const DownloadPanelStory: Story = {
  name: "DownloadPanel",
  render: () => (
    <Provider visible={["boundaries/us-counties", "raster/sample-scenes"]}>
      <div style={{ maxWidth: 420 }}>
        <DownloadPanel collectionIds={["boundaries/us-counties", "raster/sample-scenes"]} inView={false} />
      </div>
    </Provider>
  ),
};
