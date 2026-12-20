import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { CatalogExplorerApp, CatalogPortalApp, createMemoryWebMaps, type WebMapRecord } from "../../src";
import { CATALOG_URL } from "../catalog";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../sampleCatalog";

const meta = { title: "Web maps", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const me = { id: "pat", name: "Pat Planner" };
const day = 86_400_000;

const referenceMaps = (): WebMapRecord[] => [
  {
    id: "counties-and-countries",
    owner: me,
    created: new Date(Date.now() - 3 * day).toISOString(),
    updated: new Date(Date.now() - 3 * day).toISOString(),
    map: {
      version: 1,
      title: "Counties over countries",
      summary: "County outlines over the world's countries.",
      tags: ["boundaries"],
      layers: [
        { collection: "reference/natural-earth-countries", opacity: 0.6 },
        { collection: "boundaries/us-counties", title: "Counties", symbology: { type: "single", color: "#1d5fb8" } },
      ],
      view: { center: [-98.5, 39.5], zoom: 3.4 },
    },
  },
];

/**
 * `<CatalogExplorerApp webMaps={...} edit />`: the Map workspace with a saved map open to change (here "Counties over
 * countries"). Add data, rename or restyle layers in Layers, then Save. "New map" in the Save panel starts an empty one.
 */
export const MapViewer: Story = {
  render: function Render() {
    const webMaps = useMemo(() => createMemoryWebMaps({ owner: me, maps: referenceMaps() }), []);
    return <CatalogExplorerApp catalogUrl={CATALOG_URL} webMaps={webMaps} webMap="counties-and-countries" edit syncUrl={false} links={[]} />;
  },
};

/**
 * The same saved map as people open it: view-only. Its author's layers, styles, view and tools, with the legend first
 * and nothing that changes the map. Edit (here, for its owner) leads to the workspace; everyone else gets Open in Map,
 * a copy of their own to explore.
 */
export const ViewOnly: Story = {
  name: "View-only map",
  render: function Render() {
    const webMaps = useMemo(() => createMemoryWebMaps({ owner: me, maps: referenceMaps() }), []);
    return <CatalogExplorerApp catalogUrl={CATALOG_URL} webMaps={webMaps} webMap="counties-and-countries" syncUrl={false} links={[]} />;
  },
};

/** A new, empty map: nothing on it until layers are turned on from the Data panel. Save asks for a title. */
export const NewMap: Story = {
  render: function Render() {
    const webMaps = useMemo(() => createMemoryWebMaps({ owner: me }), []);
    return <CatalogExplorerApp catalogUrl={CATALOG_URL} webMaps={webMaps} webMap={null} syncUrl={false} links={[]} />;
  },
};

const sampleMaps = (): WebMapRecord[] => [
  {
    id: "heat-this-week",
    owner: me,
    created: new Date(Date.now() - day).toISOString(),
    map: {
      version: 1,
      title: "Heat this week",
      summary: "Forecast highs with county outlines, for heat planning.",
      description: "Forecast temperature under county boundaries, with stations on top. Saved from the map viewer.",
      tags: ["heat", "planning"],
      layers: [
        { collection: "weather/hrrr-temperature" },
        { collection: "boundaries/counties", visible: false },
        { collection: "weather/stations", title: "Weather stations" },
      ],
    },
  },
  {
    id: "wind-and-gusts",
    owner: { id: "sam", name: "Sam Analyst" },
    created: new Date(Date.now() - 12 * day).toISOString(),
    map: { version: 1, title: "Wind and gusts", summary: "Gust forecast for field crews.", layers: [{ collection: "weather/wind-gusts" }] },
  },
];

/** Web maps listed beside the datasets as items of kind "Map": filter by Type, open one for its item page. */
export const PortalWithMaps: Story = {
  render: function Render() {
    const webMaps = useMemo(() => createMemoryWebMaps({ owner: me, maps: sampleMaps() }), []);
    return <CatalogPortalApp catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch} webMaps={webMaps} subtitle="Open data portal" syncUrl={false} />;
  },
};

/** A web map's item page: View, its layers (each links to its dataset), tags, Delete for its owner. */
export const MapItemPage: Story = {
  render: function Render() {
    const webMaps = useMemo(() => createMemoryWebMaps({ owner: me, maps: sampleMaps() }), []);
    return (
      <CatalogPortalApp
        catalogUrl={SAMPLE_CATALOG_URL}
        fetch={sampleFetch}
        webMaps={webMaps}
        subtitle="Open data portal"
        syncUrl={false}
        initialItem="heat-this-week"
        mapViewerHref={(id) => `?webmap=${encodeURIComponent(id)}`}
      />
    );
  },
};
