import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { CatalogHero, CatalogPortalApp, DataCatalog, DatasetCard, FacetGroup, PortolanProvider } from "../src";
import { SAMPLE_CATALOG_URL, sampleFetch } from "./sampleCatalog";

const meta = { title: "Data discovery", parameters: { layout: "fullscreen" } } satisfies Meta;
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
        <div style={{ background: "#f5f7fa", minHeight: "100vh" }}>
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
      <div style={{ background: "#f5f7fa", minHeight: "100vh" }}>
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

const thumb = (from: string, to: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="16" height="9" fill="url(#a)"/></svg>`,
  )}`;

/** One `DatasetCard` with plain values: no catalog needed. Grid and list shapes. */
export const Card: Story = {
  name: "DatasetCard",
  parameters: { layout: "padded" },
  render: () => (
    <div style={{ display: "grid", gap: 24, maxWidth: 900, fontFamily: "system-ui" }}>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
        <li style={{ display: "flex" }}>
          <DatasetCard
            title="Air temperature, hourly forecast"
            onOpen={() => {}}
            description="Two-metre air temperature for the contiguous US on a 3 km grid."
            thumbnail={thumb("#4575b4", "#d73027")}
            publisher={{ name: "Ana Ruiz" }}
            kind="Raster"
            tags={["temperature", "forecast", "hourly", "CONUS"]}
            meta={["Updated today"]}
          />
        </li>
        <li style={{ display: "flex" }}>
          <DatasetCard
            title="US counties"
            href="https://example.com/counties"
            description="County boundaries with names and FIPS codes."
            thumbnail={thumb("#c6dbef", "#2171b5")}
            publisher={{ name: "GIS team" }}
            kind="Vector"
            tags={["boundaries"]}
            meta={["Published in 2025"]}
          />
        </li>
      </ul>
      <DatasetCard
        layout="list"
        title="Wind and gusts"
        onOpen={() => {}}
        description="Wind speed, direction and gusts at 10 m, hourly."
        thumbnail={thumb("#fec44f", "#8c2d04")}
        publisher={{ name: "Ben Okafor" }}
        kind="Time series"
        tags={["wind", "gusts"]}
        meta={["Published this week"]}
      />
    </div>
  ),
};

/** The search band on its own, with topic shortcuts and headline numbers. */
export const Hero: Story = {
  name: "CatalogHero",
  render: function Render() {
    const [q, setQ] = useState("");
    const [topics, setTopics] = useState<string[]>(["forecast"]);
    return (
      <CatalogHero
        title="Weather and climate data"
        text="Forecasts, observations and boundaries for the United States, ready for the map."
        query={q}
        onQuery={setQ}
        topics={["temperature", "forecast", "wind", "precipitation", "heat"]}
        selectedTopics={topics}
        onTopic={(t) => setTopics((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]))}
        stats={[
          { value: 12, label: "datasets" },
          { value: 6, label: "providers" },
        ]}
      />
    );
  },
};

/** One filter group: checkboxes with counts, chosen ones in a light fill, "Show all" past six. */
export const Facets: Story = {
  name: "FacetGroup",
  parameters: { layout: "padded" },
  render: function Render() {
    const [on, setOn] = useState<string[]>(["NOAA"]);
    const options = [
      { value: "NOAA", count: 5 },
      { value: "USGS", count: 3 },
      { value: "Earthal Labs", count: 2 },
      { value: "NASA", count: 1 },
      { value: "ECMWF", count: 1 },
      { value: "US Census Bureau", count: 1 },
      { value: "Copernicus", count: 1 },
      { value: "State of Texas", count: 1 },
    ];
    return (
      <div className="rgl-discover" style={{ maxWidth: 260 }}>
        <FacetGroup title="Provider" options={options} selected={on} onToggle={(v) => setOn((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]))} />
      </div>
    );
  },
};

/** The portal's item page for one sample dataset. */
export const ItemPage: Story = {
  name: "CatalogPortalApp: item page",
  render: () => (
    <CatalogPortalApp
      catalogUrl={SAMPLE_CATALOG_URL}
      fetch={sampleFetch}
      subtitle="Open data portal"
      syncUrl={false}
      initialItem="boundaries/heat-index-blocks"
    />
  ),
};
