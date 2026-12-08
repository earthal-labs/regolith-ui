import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogExplorerApp, DashboardApp, DataViewerApp, TimeViewerApp } from "../src";
import { CATALOG_URL } from "./catalog";

const meta = { title: "Templates", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** `<CatalogExplorerApp catalogUrl={...} />`: every tool in an action bar beside the map. The Regolith viewer pattern. */
export const CatalogExplorer: Story = {
  render: () => (
    <CatalogExplorerApp
      catalogUrl={CATALOG_URL}
      subtitle="Portolan reference catalog"
      initialVisible={["boundaries/us-counties"]}
      syncUrl={false}
      bookmarks={[
        { name: "Contiguous United States", bbox: [-125, 24, -66.9, 49.5] },
        { name: "Washington State", bbox: [-124.8, 45.5, -116.9, 49] },
      ]}
    />
  ),
};

/** `<DataViewerApp catalogUrl={...} collectionId={...} />`: one dataset with filter, table, details and downloads. */
export const DataViewer: Story = {
  render: () => <DataViewerApp catalogUrl={CATALOG_URL} collectionId="reference/natural-earth-populated-places" subtitle="Natural Earth, public domain" />,
};

/** `<TimeViewerApp catalogUrl={...} collectionId={...} />`: a map driven by a time slider. The forecast/time-series pattern. */
export const TimeViewer: Story = {
  render: () => (
    <TimeViewerApp
      catalogUrl={CATALOG_URL}
      collectionId="raster/sample-scenes"
      subtitle="Sample scenes, stepped by acquisition date"
      bounds={[-78.9, 23.6, -76.6, 25.5]}
    />
  ),
};

/** `<DashboardApp catalogUrl={...} collectionId={...} />`: search, filter, map, and figures and charts that follow the view. */
export const Dashboard: Story = {
  render: () => (
    <DashboardApp
      catalogUrl={CATALOG_URL}
      collectionId="boundaries/boston-open-space"
      title="Boston open space"
      subtitle="City of Boston open data"
      statColumn="ACRES"
      statUnit="acres"
      statLabel="area"
      searchDetailColumn="DISTRICT"
      bounds={[-71.19, 42.23, -70.99, 42.4]}
      charts={[
        { column: "DISTRICT", valueColumn: "ACRES", aggregate: "sum", title: "Acres by district" },
        { column: "TypeLong", title: "Open spaces by type" },
      ]}
    />
  ),
};
