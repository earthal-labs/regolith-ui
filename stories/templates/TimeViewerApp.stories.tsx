import type { Meta, StoryObj } from "@storybook/react-vite";
import { TimeViewerApp } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Templates/TimeViewerApp", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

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
