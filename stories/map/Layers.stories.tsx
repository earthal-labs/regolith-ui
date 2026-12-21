import type { Meta, StoryObj } from "@storybook/react-vite";
import { Download, Layers } from "lucide-react";
import {
  ActionPanels,
  CatalogBrowser,
  CatalogLayers,
  DownloadPanel,
  FeatureInfo,
  Map,
  MapLegend,
  MapProblems,
  PortolanProvider,
  Shell,
  type FetchLike,
} from "../../src";
import { CATALOG_URL, US_VIEW } from "../catalog";

/**
 * Every component together: the "catalog URL in, map out" case, in a few lines of JSX. `Shell` and `ActionPanels` keep
 * the map full screen; the catalog and downloads open as panels beside it (sheets on a phone), and the legend folds into the map.
 */
function Explorer({ catalogUrl, initialVisible, bounds }: { catalogUrl: string; initialVisible: string[]; bounds?: [number, number, number, number] }) {
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={initialVisible} view={US_VIEW}>
      <Shell
        start={
          <ActionPanels
            label="Map tools"
            items={[
              { id: "data", label: "Data", icon: Layers, content: <CatalogBrowser headingLevel={3} /> },
              { id: "downloads", label: "Downloads", icon: Download, content: <DownloadPanel /> },
            ]}
          />
        }
      >
        <Map label="Catalog map" bounds={bounds}>
          <CatalogLayers />
          <FeatureInfo />
          <MapLegend />
        </Map>
      </Shell>
    </PortolanProvider>
  );
}

const meta = {
  title: "Map/Layers",
  component: Explorer,
  parameters: { layout: "fullscreen" },
  args: { catalogUrl: CATALOG_URL, initialVisible: ["boundaries/us-counties"] },
} satisfies Meta<typeof Explorer>;
export default meta;

export const ReferenceCatalog: StoryObj<typeof meta> = {};
export const RasterScenes: StoryObj<typeof meta> = {
  args: { initialVisible: ["raster/sample-scenes"], bounds: [-78.9, 23.6, -76.6, 25.5] },
};
export const PointsFromGeoParquet: StoryObj<typeof meta> = { args: { initialVisible: ["reference/natural-earth-populated-places"] } };

// A one-raster catalog held in memory: its file is in a projection the library has no definition for.
const UNDRAWABLE = "https://undrawable.regolith.test/";
const undrawable: Record<string, unknown> = {
  "catalog.json": { type: "Catalog", id: "relief", title: "Relief", description: "One raster.", links: [{ rel: "child", href: "./relief/collection.json" }] },
  "relief/collection.json": {
    type: "Collection",
    id: "relief",
    title: "Shaded relief",
    description: "Shaded relief of the harbour.",
    license: "CC0-1.0",
    extent: { spatial: { bbox: [[-74.3, 40.5, -73.7, 40.9]] }, temporal: { interval: [[null, null]] } },
    links: [],
    assets: {
      data: { href: "./relief.tif", type: "image/tiff; application=geotiff; profile=cloud-optimized", roles: ["data"], "proj:code": "EPSG:2263" },
    },
  },
};
const undrawableFetch: FetchLike = async (url) => {
  const doc = undrawable[String(url).slice(UNDRAWABLE.length)];
  return doc ? new Response(JSON.stringify(doc)) : new Response("", { status: 404 });
};

/**
 * A layer that is on but can't be drawn says why: `MapProblems` puts the layer's reason over the map. Here the raster
 * is in a projection the map doesn't know; a raster whose projection the catalog doesn't list reads the same way. The
 * map templates include `MapProblems`; a map of your own adds it beside its layers.
 */
export const LayerThatCantBeDrawn: StoryObj<typeof meta> = {
  render: () => (
    <PortolanProvider catalogUrl={`${UNDRAWABLE}catalog.json`} fetch={undrawableFetch} initialVisible={["relief"]}>
      <Shell>
        <Map label="Catalog map">
          <CatalogLayers />
          <MapProblems />
          <MapLegend />
        </Map>
      </Shell>
    </PortolanProvider>
  ),
};
