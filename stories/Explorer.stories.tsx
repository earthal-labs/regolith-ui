import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogBrowser, CatalogLayers, DownloadPanel, FeatureInfo, Legend, Map, PortolanProvider } from "../src";
import { CATALOG_URL } from "./catalog";

/** Every component together: the "catalog URL in, map out" case, in about ten lines of JSX. */
function Explorer({ catalogUrl, initialVisible, bounds }: { catalogUrl: string; initialVisible: string[]; bounds?: [number, number, number, number] }) {
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={initialVisible}>
      <style>{`
        .explorer { display: grid; grid-template-columns: minmax(260px, 340px) 1fr; height: 100vh; }
        .explorer aside { overflow: auto; padding: 12px; display: grid; gap: 12px; align-content: start; background: #e4e8ee; }
        .explorer main { position: relative; }
        @media (max-width: 700px) {
          .explorer { grid-template-columns: 1fr; grid-template-rows: 55vh auto; height: auto; }
          .explorer main { grid-row: 1; }
        }
      `}</style>
      <div className="explorer">
        <aside>
          <CatalogBrowser />
          <Legend />
          <DownloadPanel />
        </aside>
        <main>
          <Map label="Catalog map" bounds={bounds}>
            <CatalogLayers />
            <FeatureInfo />
          </Map>
        </main>
      </div>
    </PortolanProvider>
  );
}

const meta = {
  title: "Examples/Catalog explorer",
  component: Explorer,
  args: { catalogUrl: CATALOG_URL, initialVisible: ["boundaries/us-counties"] },
} satisfies Meta<typeof Explorer>;
export default meta;

export const ReferenceCatalog: StoryObj<typeof meta> = {};
export const RasterScenes: StoryObj<typeof meta> = {
  args: { initialVisible: ["raster/sample-scenes"], bounds: [-78.9, 23.6, -76.6, 25.5] },
};
export const PointsFromGeoParquet: StoryObj<typeof meta> = { args: { initialVisible: ["reference/natural-earth-populated-places"] } };
