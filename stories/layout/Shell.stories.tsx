import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogBrowser, CatalogLayers, HeaderBar, Legend, Map, Panel, PortolanProvider, Shell } from "../../src";
import { CATALOG_URL, US_VIEW } from "../catalog";

const meta = { title: "Layout/Shell", component: Shell, tags: ["autodocs"], parameters: { layout: "fullscreen" } } satisfies Meta<typeof Shell>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Shell frames a map app: header, start and end columns, a bottom strip. Name a column or strip (`startLabel`...) and a
 * phone keeps the map full screen, opening it as a sheet from a tab bar under the map.
 */
export const Playground: Story = {
  args: { children: null },
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={["boundaries/us-counties"]} view={US_VIEW}>
      <Shell
        header={<HeaderBar title="County explorer" subtitle="Built from Shell, HeaderBar and Panel" />}
        startLabel="Catalog"
        endLabel="Legend"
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
