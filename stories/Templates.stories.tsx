import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogExplorerApp, CatalogPortalApp, DashboardApp, DataViewerApp, TimeViewerApp, useDemoAuth, type AuthUser } from "../src";
import { CATALOG_URL } from "./catalog";

const meta = { title: "Templates", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** `<CatalogExplorerApp catalogUrl={...} />`: every tool in an action bar beside the map. The Regolith viewer pattern. */
export const CatalogExplorer: Story = {
  render: () => (
    <CatalogExplorerApp
      catalogUrl={CATALOG_URL}
      subtitle="Portolan reference catalog"
      initialVisible={["boundaries/us-counties"]}
      syncUrl={false}
      bookmarks={[
        { name: "Contiguous United States", bbox: [-125, 24, -66.9, 49.5] },
        { name: "Washington State", bbox: [-124.8, 45.5, -116.9, 49] },
      ]}
    />
  ),
};

/** `<DataViewerApp catalogUrl={...} collectionId={...} />`: one dataset with filter, table, details and downloads. */
export const DataViewer: Story = {
  render: () => <DataViewerApp catalogUrl={CATALOG_URL} collectionId="reference/natural-earth-populated-places" subtitle="Natural Earth, public domain" />,
};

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

/** `<DashboardApp catalogUrl={...} collectionId={...} />`: search, filter, map, and figures and charts that follow the view. */
export const Dashboard: Story = {
  render: () => (
    <DashboardApp
      catalogUrl={CATALOG_URL}
      collectionId="boundaries/boston-open-space"
      title="Boston open space"
      subtitle="City of Boston open data"
      statColumn="ACRES"
      statUnit="acres"
      statLabel="area"
      searchDetailColumn="DISTRICT"
      bounds={[-71.19, 42.23, -70.99, 42.4]}
      charts={[
        { column: "DISTRICT", valueColumn: "ACRES", aggregate: "sum", title: "Acres by district" },
        { column: "TypeLong", title: "Open spaces by type" },
      ]}
    />
  ),
};

/** `<CatalogPortalApp catalogUrl={...} />`: a gallery of datasets, an item page for each, and a map view. The open-data portal pattern. */
export const Portal: Story = {
  render: () => <CatalogPortalApp catalogUrl={CATALOG_URL} subtitle="Open data portal" />,
};

/** The portal opened straight on one dataset's item page. */
export const PortalItemPage: Story = {
  name: "Portal: item page",
  render: () => <CatalogPortalApp catalogUrl={CATALOG_URL} subtitle="Open data portal" initialItem="boundaries/boston-open-space" />,
};

const demoUser: AuthUser = { id: "demo", name: "Demo Analyst", email: "analyst@example.com", roles: ["staff"] };

/** For the demo, mark one collection as restricted to the "staff" role, as a catalog would with `regolith:access`. */
const restrictingFetch = async (url: string, init?: RequestInit) => {
  const res = await fetch(url, init);
  if (!url.endsWith("boston-open-space/collection.json")) return res;
  const json = await res.json();
  json["regolith:access"] = { level: "restricted", roles: ["staff"] };
  return new Response(JSON.stringify(json), { headers: { "Content-Type": "application/json" } });
};

/**
 * The portal with sign-in. Boston Open Space is restricted to "staff": signed out, it isn't listed, counted or
 * found at all; "Sign in" (a demo adapter here, Clerk or similar in an app) brings it in, marked "Restricted".
 * Real protection happens on the server, which should also leave it out of the catalog it sends.
 */
export const PortalWithSignIn: Story = {
  name: "Portal: with sign-in",
  render: function Render() {
    const auth = useDemoAuth(demoUser);
    return <CatalogPortalApp catalogUrl={CATALOG_URL} subtitle="Open data portal" auth={auth} fetch={restrictingFetch} />;
  },
};
