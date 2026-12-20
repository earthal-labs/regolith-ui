import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogPortalApp, useDemoAuth, type AuthUser } from "../../src";
import { CATALOG_URL } from "../catalog";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../sampleCatalog";
import type { FetchLike } from "../../src/core";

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

/**
 * A static site: no backend, its settings in the `site` prop (or the catalog's `"regolith:viewer".site`). Home, a
 * banner and footer links show; sign-in, groups and the Organization pages don't. See docs/static-sites.md.
 */
export const StaticSite: Story = {
  name: "Portal: static site",
  render: () => (
    <CatalogPortalApp
      catalogUrl={CATALOG_URL}
      home
      syncUrl={false}
      site={{
        site: { name: "Open data", accent: "#0f6f74" },
        home: { title: "Open data", tagline: "Maps and tables from one catalog, on any static host." },
        footer: [
          { label: "Privacy", href: "#privacy" },
          { label: "Accessibility", href: "#accessibility" },
        ],
        banner: { message: "This is a static site: no sign-in, no server.", tone: "info" },
      }}
    />
  ),
};

/** The portal opened straight on one dataset's item page. */
export const PortalItemPage: Story = {
  name: "Portal: item page",
  render: () => <CatalogPortalApp catalogUrl={CATALOG_URL} subtitle="Open data portal" initialItem="boundaries/boston-open-space" />,
};

/**
 * A dataset's "View": the dataset on its own in the view-only map, with the tools to look at it. With a map page
 * (`mapHref`), Open in Map takes it into the Map workspace as a layer.
 */
export const PortalDatasetView: Story = {
  name: "Portal: a dataset's View",
  // The portal's own address for a dataset's map page.
  loaders: [
    async () => {
      history.replaceState(null, "", `${location.pathname}${location.search}#map=${encodeURIComponent("boundaries/boston-open-space")}`);
      return {};
    },
  ],
  render: () => (
    <CatalogPortalApp
      catalogUrl={CATALOG_URL}
      subtitle="Open data portal"
      mapHref="./iframe.html?id=templates-catalogexplorerapp--catalog-explorer&viewMode=story"
    />
  ),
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

const FRENCH: Record<string, string> = {
  "Sample data catalog": "Catalogue de données d'exemple",
  Weather: "Météo",
  "Earth observation": "Observation de la Terre",
  "Boundaries and water": "Limites et eau",
  "Air temperature, hourly forecast": "Température de l'air, prévision horaire",
  "Wind and gusts": "Vent et rafales",
  "Precipitation, 24-hour totals": "Précipitations sur 24 heures",
  "Land cover 2021": "Occupation du sol 2021",
  "US counties": "Comtés des États-Unis",
  "Weather, climate and boundary data for the United States. A made-up catalog for trying the components.":
    "Données météo, climat et limites pour les États-Unis. Un catalogue inventé pour essayer les composants.",
};

/**
 * Serves the sample catalog in English with a French translation beside it, the way Portolan publishes languages:
 * each JSON file names its `language` and links its translation with `rel: "alternate"` and `hreflang`.
 */
const bilingualFetch: FetchLike = async (url, init) => {
  const french = url.endsWith("?lang=fr");
  const res = await sampleFetch(url.replace("?lang=fr", ""), init);
  if (!res.ok) return res;
  const json = await res.json();
  if (json.type !== "Catalog" && json.type !== "Collection") return new Response(JSON.stringify(json), { headers: { "content-type": "application/json" } });
  const own = url.replace("?lang=fr", "");
  json.language = french ? { code: "fr", name: "Français" } : { code: "en", name: "English" };
  json.links = [...(json.links ?? []), { rel: "alternate", href: french ? own : `${own}?lang=fr`, hreflang: french ? "en" : "fr", type: "application/json" }];
  if (french) {
    json.title = FRENCH[json.title] ?? json.title;
    json.description = FRENCH[json.description] ?? (json.type === "Collection" ? "Version française." : json.description);
  }
  return new Response(JSON.stringify(json), { headers: { "content-type": "application/json" } });
};

/**
 * A catalog published in two languages. The language menu in the site bar appears because the catalog offers more
 * than one; choosing French reloads the catalog's text in French and remembers the choice. A site can set the
 * language it opens in, and hide the menu, under Site settings.
 */
export const PortalTwoLanguages: Story = {
  name: "Portal: two languages",
  render: () => <CatalogPortalApp catalogUrl={SAMPLE_CATALOG_URL} fetch={bilingualFetch} subtitle="Open data portal" />,
};
