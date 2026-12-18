import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { CatalogPortalApp, DataCatalog, FacetGroup, PortolanProvider } from "../../src";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../sampleCatalog";

const meta = { title: "Catalog/DataCatalog", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `<DataCatalog hero onOpen={...} />`: the catalog as a marketplace. Search, filters with counts (type, category,
 * provider, tag, licence), sort, grid or list, and dataset cards. Runs on an in-memory sample catalog.
 */
export const Marketplace: Story = {
  render: function Render() {
    const [opened, setOpened] = useState<string | null>(null);
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <div style={{ background: "var(--rgl-page, var(--rgl-surface))", minHeight: "100vh" }}>
          <DataCatalog hero onOpen={(c) => setOpened(c.title)} />
          {opened ? (
            <p role="status" style={{ textAlign: "center", fontFamily: "system-ui", paddingBottom: 24 }}>
              Opened {opened}
            </p>
          ) : null}
        </div>
      </PortolanProvider>
    );
  },
};

/** The same catalog as a list, like a data lake's repository list: one row per dataset, facts on the right. */
export const ListLayout: Story = {
  name: "Marketplace: list",
  render: () => (
    <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
      <div style={{ background: "var(--rgl-page, var(--rgl-surface))", minHeight: "100vh" }}>
        <DataCatalog defaultLayout="list" defaultSort="updated" headingLevel={2} onOpen={() => {}} />
      </div>
    </PortolanProvider>
  ),
};

/** `CatalogPortalApp` now opens on the marketplace; each card leads to the item page and the map. */
export const Portal: Story = {
  name: "CatalogPortalApp",
  render: () => (
    <CatalogPortalApp catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch} subtitle="Open data portal" links={[{ label: "Map", href: "#" }]} syncUrl={false} />
  ),
};

/** One filter group: checkboxes with counts, chosen ones in a light fill, "Show all" past six. */
export const Facets: Story = {
  name: "FacetGroup",
  parameters: { layout: "padded" },
  render: function Render() {
    const [on, setOn] = useState<string[]>(["NOAA", "Department of Natural Resources, Division of Water Quality Monitoring"]);
    const options = [
      { value: "NOAA", count: 5 },
      { value: "USGS", count: 3 },
      { value: "Earthal Labs", count: 2 },
      { value: "NASA", count: 1 },
      { value: "ECMWF", count: 1 },
      { value: "US Census Bureau", count: 1 },
      { value: "Copernicus", count: 1 },
      { value: "State of Texas", count: 1 },
      // A long name, as real publishers have: cut with an ellipsis, whole on hover, its count still in view.
      { value: "Department of Natural Resources, Division of Water Quality Monitoring", count: 14 },
    ];
    return (
      <div className="rgl-discover" style={{ maxWidth: 260 }}>
        <FacetGroup title="Provider" options={options} selected={on} onToggle={(v) => setOn((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]))} />
      </div>
    );
  },
};
