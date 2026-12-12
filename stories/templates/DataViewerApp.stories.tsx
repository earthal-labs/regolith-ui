import type { Meta, StoryObj } from "@storybook/react-vite";
import { DataViewerApp } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Templates/DataViewerApp", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** `<DataViewerApp catalogUrl={...} collectionId={...} />`: one dataset with filter, table, details and downloads. */
export const DataViewer: Story = {
  render: () => <DataViewerApp catalogUrl={CATALOG_URL} collectionId="reference/natural-earth-populated-places" subtitle="Natural Earth, public domain" />,
};
