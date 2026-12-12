import type { Meta, StoryObj } from "@storybook/react-vite";
import { DashboardApp } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Templates/DashboardApp", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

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
