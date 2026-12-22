import type { Meta, StoryObj } from "@storybook/react-vite";
import { AttributeTable, Chart, CollectionInfo, CopyList, CopyRow, FeatureFilter, FeatureSearch, Legend, Panel, SummaryStats } from "../../src";
import { WithMap } from "../support/WithMap";

const meta = { title: "Data/Tables, charts and filters", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const openSpace = "boundaries/boston-open-space";

const boston: [number, number, number, number] = [-71.19, 42.23, -70.99, 42.4];

/** Filter by attributes using the catalog's column list; the legend and map follow. */
export const FeatureFilterStory: Story = {
  name: "FeatureFilter",
  render: () => (
    <WithMap
      label="Filter"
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

/** Type-ahead search over a collection's attributes. Pick a result to zoom to it. */
export const FeatureSearchStory: Story = {
  name: "FeatureSearch",
  render: () => (
    <WithMap
      label="Search"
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

/** Rows of the GeoParquet data: sort, search, page, only-in-view, zoom to a row. Follows the filter. */
export const AttributeTableStory: Story = {
  name: "AttributeTable",
  render: () => (
    <WithMap
      label="Filter"
      visible={["reference/natural-earth-populated-places"]}
      side={
        <Panel heading="Filter">
          <FeatureFilter />
        </Panel>
      }
      bottomLabel="Table"
      bottom={<AttributeTable collectionId="reference/natural-earth-populated-places" pageSize={10} />}
    />
  ),
};

/**
 * A file too large to read whole (here, anything over 2 MB) is read in parts: a page of rows at a time, the columns a
 * search could match, the one column a sort orders by. Never its geometry, which is most of this 7 MB file.
 */
export const AttributeTableLargeStory: Story = {
  name: "AttributeTable, large file",
  render: () => (
    <WithMap
      label="Legend"
      visible={["boundaries/us-counties"]}
      side={
        <Panel heading="Legend">
          <Legend />
        </Panel>
      }
      bottomLabel="Table"
      bottom={<AttributeTable collectionId="boundaries/us-counties" pageSize={10} maxBytes={2_000_000} />}
    />
  ),
};

/** Headline figures that follow the filter and the map view. Pan the map to watch them change. */
export const SummaryStatsStory: Story = {
  name: "SummaryStats",
  render: () => (
    <WithMap
      label="Stats"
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
      label="Charts"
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

/** The collection's metadata: description, licence, providers, extent, columns and links. */
export const CollectionInfoStory: Story = {
  name: "CollectionInfo",
  render: () => (
    <WithMap
      label="Details"
      visible={["boundaries/us-counties"]}
      side={
        <Panel heading="Details">
          <CollectionInfo collectionId="boundaries/us-counties" />
        </Panel>
      }
    />
  ),
};

/** `CopyList` with `CopyRow`s: named links a reader copies into another tool, each with its own copy button. */
export const CopyListStory: Story = {
  name: "Copy list",
  parameters: { layout: "padded" },
  render: () => (
    <div style={{ maxInlineSize: 520 }}>
      <CopyList heading="Use in your GIS" headingLevel={3}>
        <CopyRow name="GeoParquet" url="https://data.example.com/parcels/parcels.parquet" />
        <CopyRow name="Vector tiles" url="https://data.example.com/parcels/parcels.pmtiles" />
      </CopyList>
    </div>
  ),
};
