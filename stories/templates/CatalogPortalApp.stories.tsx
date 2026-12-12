import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogPortalApp, useDemoAuth, type AuthUser } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Templates/CatalogPortalApp", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const demoUser: AuthUser = { id: "demo", name: "Demo Analyst", email: "analyst@example.com", roles: ["staff"] };

/** For the demo, mark one collection as restricted to the "staff" role, as a catalog would with `regolith:access`. */
const restrictingFetch = async (url: string, init?: RequestInit) => {
  const res = await fetch(url, init);
  if (!url.endsWith("boston-open-space/collection.json")) return res;
  const json = await res.json();
  json["regolith:access"] = { level: "restricted", roles: ["staff"] };
  return new Response(JSON.stringify(json), { headers: { "Content-Type": "application/json" } });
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
