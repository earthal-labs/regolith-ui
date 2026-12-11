import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import {
  AttributeTable,
  Chart,
  BasemapGallery,
  Bookmarks,
  CatalogLayers,
  CollectionInfo,
  Coordinates,
  DownloadPanel,
  ExportImage,
  FeatureFilter,
  FeatureInfo,
  FeatureSearch,
  LayerList,
  Legend,
  Map,
  MapOverlay,
  Measure,
  Panel,
  PortolanProvider,
  ShareButton,
  SummaryStats,
} from "../src";
import { CATALOG_URL } from "./catalog";

const meta = { title: "Tools", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A tool panel beside a live map, so each story shows the tool doing its job. */
function WithMap({ visible, side, bottom, bounds }: { visible: string[]; side: ReactNode; bottom?: ReactNode; bounds?: [number, number, number, number] }) {
  return (
    <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={visible}>
      <style>{`
        .tool-demo { display: grid; grid-template-columns: minmax(260px, 340px) 1fr; grid-template-rows: 1fr auto; height: 100vh; font-family: system-ui, sans-serif; }
        .tool-demo > aside { grid-row: 1 / span 2; overflow: auto; padding: 12px; background: #e4e8ee; display: grid; grid-auto-rows: max-content; gap: 12px; align-content: start; }
        .tool-demo > main { position: relative; min-height: 300px; }
        .tool-demo > .tool-demo__bottom { max-height: 45vh; overflow: auto; }
        @media (max-width: 700px) { .tool-demo { grid-template-columns: 1fr; grid-template-rows: 55vh auto auto; height: auto; } .tool-demo > aside { grid-row: 2; } .tool-demo > main { grid-row: 1; } }
      `}</style>
      <div className="tool-demo">
        <aside>{side}</aside>
        <main>
          <Map label="Map" bounds={bounds}>
            <CatalogLayers />
            <FeatureInfo />
          </Map>
        </main>
        {bottom ? <div className="tool-demo__bottom">{bottom}</div> : null}
      </div>
    </PortolanProvider>
  );
}

const counties = ["reference/natural-earth-countries", "boundaries/us-counties"];

/** Reorder, hide, change opacity and remove the layers on the map. */
export const LayerListStory: Story = {
  name: "LayerList",
  render: () => (
    <WithMap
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
      visible={["boundaries/us-counties"]}
      side={
        <Panel heading="Basemap">
          <BasemapGallery />
        </Panel>
      }
    />
  ),
};

/** Filter by attributes using the catalog's column list; the legend and map follow. */
export const FeatureFilterStory: Story = {
  name: "FeatureFilter",
  render: () => (
    <WithMap
      visible={["boundaries/us-counties"]}
      side={
        <>
          <Panel heading="Filter">
            <FeatureFilter />
          </Panel>
          <Panel heading="Legend">
            <Legend />
          </Panel>
        </>
      }
    />
  ),
};

/** The collection's metadata: description, licence, providers, extent, columns and links. */
export const CollectionInfoStory: Story = {
  name: "CollectionInfo",
  render: () => (
    <WithMap
      visible={["boundaries/us-counties"]}
      side={
        <Panel heading="Details">
          <CollectionInfo collectionId="boundaries/us-counties" />
        </Panel>
      }
    />
  ),
};

/** Rows of the GeoParquet data: sort, search, page, only-in-view, zoom to a row. Follows the filter. */
export const AttributeTableStory: Story = {
  name: "AttributeTable",
  render: () => (
    <WithMap
      visible={["reference/natural-earth-populated-places"]}
      side={
        <Panel heading="Filter">
          <FeatureFilter />
        </Panel>
      }
      bottom={<AttributeTable collectionId="reference/natural-earth-populated-places" pageSize={10} />}
    />
  ),
};

/** Measure, bookmarks, export, share and coordinates together. */
export const MapTools: Story = {
  render: () => (
    <WithMap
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

function CoordinatesOverlay() {
  return (
    <MapOverlay position="bottom-right" card={false}>
      <Coordinates />
    </MapOverlay>
  );
}

const openSpace = "boundaries/boston-open-space";
const boston: [number, number, number, number] = [-71.19, 42.23, -70.99, 42.4];

/** Type-ahead search over a collection's attributes. Pick a result to zoom to it. */
export const FeatureSearchStory: Story = {
  name: "FeatureSearch",
  render: () => (
    <WithMap
      visible={[openSpace]}
      bounds={boston}
      side={
        <Panel heading="Search">
          <FeatureSearch collectionId={openSpace} detailColumn="DISTRICT" label="Find an open space" />
        </Panel>
      }
    />
  ),
};

/** Headline figures that follow the filter and the map view. Pan the map to watch them change. */
export const SummaryStatsStory: Story = {
  name: "SummaryStats",
  render: () => (
    <WithMap
      visible={[openSpace]}
      bounds={boston}
      side={
        <>
          <SummaryStats collectionId={openSpace} column="ACRES" unit="acres" stats={["count", "sum", "mean", "max"]} inView />
          <Panel heading="Filter">
            <FeatureFilter collectionId={openSpace} />
          </Panel>
        </>
      }
    />
  ),
};

/** Bar charts as tables: counts by category, a total per category, and a histogram. Each follows the filter. */
export const ChartStory: Story = {
  name: "Chart",
  render: () => (
    <WithMap
      visible={[openSpace]}
      bounds={boston}
      side={
        <>
          <Chart collectionId={openSpace} column="DISTRICT" valueColumn="ACRES" aggregate="sum" title="Acres by district" />
          <Chart collectionId={openSpace} column="TypeLong" columnPicker />
          <Chart collectionId={openSpace} column="ACRES" title="Size of open spaces (acres)" />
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
