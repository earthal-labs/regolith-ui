import type { Meta, StoryObj } from "@storybook/react-vite";
import { TimeViewerApp } from "../../src";
import { CATALOG_URL, TS_CATALOG_URL } from "../catalog";
import { needsCatalog } from "../support/needsCatalog";

const meta = { title: "Templates/TimeViewerApp", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `<TimeViewerApp catalogUrl={...} collectionId={...} />`: a map driven by a time slider. The forecast/time-series
 * pattern, here on an hourly temperature grid: the map opens on the dataset and the slider steps through its hours.
 */
export const TimeViewer: Story = {
  render: () => needsCatalog(() => <TimeViewerApp catalogUrl={TS_CATALOG_URL!} collectionId="grid-temp" subtitle="Hourly forecast, three days" />),
};

/** A collection with a single date has nothing to step through: the same page without the slider. */
export const OneDate: Story = {
  render: () => (
    <TimeViewerApp
      catalogUrl={CATALOG_URL}
      collectionId="raster/sample-scenes"
      subtitle="Sample scenes, by acquisition date"
      bounds={[-78.9, 23.6, -76.6, 25.5]}
    />
  ),
};
