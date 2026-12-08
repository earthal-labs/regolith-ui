import type { Meta, StoryObj } from "@storybook/react-vite";
import { Database, Info, Layers } from "lucide-react";
import { ActionPanels, CatalogBrowser, CatalogLayers, HeaderBar, Legend, Loader, Map, MapOverlay, Notice, Panel, PortolanProvider, Shell, Tabs } from "../src";
import { CATALOG_URL } from "./catalog";

const meta = { title: "Layout", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Shell frames a map app: header, start and end columns, a bottom strip. Columns stack under the map on phones. */
export const ShellLayout: Story = {
  name: "Shell",
  parameters: { layout: "fullscreen" },
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={["boundaries/us-counties"]}>
      <Shell
        header={<HeaderBar title="County explorer" subtitle="Built from Shell, HeaderBar and Panel" />}
        start={
          <Panel heading="Catalog">
            <CatalogBrowser headingLevel={3} />
          </Panel>
        }
        end={
          <Panel heading="Legend" collapsible>
            <Legend />
          </Panel>
        }
        bottom={<p style={{ margin: 0, padding: "0.6rem 0.9rem" }}>The bottom strip holds a time slider, a table or tabs.</p>}
      >
        <Map label="Map">
          <CatalogLayers />
        </Map>
      </Shell>
    </PortolanProvider>
  ),
};

/** ActionPanels: an action bar of tools, each opening its panel beside it (a widget controller). */
export const ActionBarStory: Story = {
  name: "ActionBar and ActionPanels",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div style={{ height: 420, display: "flex", border: "1px solid #d5dbe3" }}>
      <ActionPanels
        label="Example tools"
        items={[
          { id: "layers", label: "Layers", icon: Layers, content: <p>Layer controls go here.</p> },
          { id: "data", label: "Data", icon: Database, content: <p>Data tools go here.</p>, description: "With a description line." },
          { id: "about", label: "About", icon: Info, content: <p>Anything at all.</p> },
        ]}
      />
    </div>
  ),
};

/** Panel: heading, description, close, collapse and a pinned footer. */
export const PanelStory: Story = {
  name: "Panel",
  render: () => (
    <div style={{ display: "grid", gap: 12, maxWidth: 360 }}>
      <Panel heading="A panel" description="With a description" onClose={() => undefined} footer={<span>Footer</span>}>
        <p style={{ margin: 0 }}>Body content scrolls when it is taller than the panel.</p>
      </Panel>
      <Panel heading="Collapsible" collapsible defaultCollapsed>
        <p style={{ margin: 0 }}>Hidden until opened.</p>
      </Panel>
    </div>
  ),
};

/** Tabs follow the WAI-ARIA pattern: arrow keys, Home and End move between tabs. */
export const TabsStory: Story = {
  name: "Tabs",
  render: () => (
    <div style={{ maxWidth: 520, border: "1px solid #d5dbe3" }}>
      <Tabs
        label="Example"
        tabs={[
          { id: "a", label: "Table", content: <p>First tab</p> },
          { id: "b", label: "Details", content: <p>Second tab</p> },
          { id: "c", label: "Downloads", content: <p>Third tab</p> },
        ]}
      />
    </div>
  ),
};

/** Notices and the loader. */
export const Feedback: Story = {
  render: () => (
    <div style={{ display: "grid", gap: 8, maxWidth: 520 }}>
      <Notice kind="info" title="Information">
        The catalog has 12 collections.
      </Notice>
      <Notice kind="success" title="Saved" announce={false}>
        Your view was saved.
      </Notice>
      <Notice kind="warning" title="Large file" announce={false}>
        This file is 120 MB; download it instead.
      </Notice>
      <Notice kind="error" title="Couldn't load" announce={false}>
        HTTP 404
      </Notice>
      <Loader label="Reading data" />
    </div>
  ),
};

/** MapOverlay puts content in a map corner, stacked with MapLibre's own controls. */
export const Overlay: Story = {
  name: "MapOverlay",
  parameters: { layout: "fullscreen" },
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={["boundaries/us-counties"]}>
      <div style={{ height: "100vh" }}>
        <Map label="Map">
          <CatalogLayers />
          <MapOverlay position="top-left">
            <Legend headingLevel={2} />
          </MapOverlay>
          <MapOverlay position="bottom-right">
            <span>Bottom right</span>
          </MapOverlay>
        </Map>
      </div>
    </PortolanProvider>
  ),
};
