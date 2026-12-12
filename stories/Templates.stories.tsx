import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CatalogExplorerApp,
  CatalogPortalApp,
  DashboardApp,
  DataViewerApp,
  EmbedMapApp,
  Notice,
  StoryMapApp,
  TimeViewerApp,
  useDemoAuth,
  type AuthUser,
  type StoryChapter,
} from "../src";
import { CATALOG_URL, TS_CATALOG_URL } from "./catalog";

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

const TOUR: StoryChapter[] = [
  {
    id: "world",
    title: "Every country",
    body: "A story map walks readers through a place one chapter at a time. Scroll the text and the map follows: its view, its layers and, for forecasts, its time.\n\nThis chapter shows the world's countries.",
    layers: ["reference/natural-earth-countries"],
    bounds: [-170, -50, 175, 75],
  },
  {
    id: "cities",
    title: "Where people live",
    body: "Each chapter names the layers it shows. Here, populated places join the countries.",
    layers: ["reference/natural-earth-countries", "reference/natural-earth-populated-places"],
    bounds: [-130, 15, -60, 55],
  },
  {
    id: "counties",
    title: "Down to the county",
    body: "Chapters can fly to a point and zoom, or fit a box. This one fits the lower 48.",
    layers: ["boundaries/us-counties"],
    bounds: [-125, 24, -66.9, 49.5],
  },
  {
    id: "boston",
    title: "One city's open space",
    body: "And a story can end on a single neighborhood: parks, playgrounds and cemeteries in Boston.",
    layers: ["boundaries/boston-open-space"],
    center: [-71.08, 42.33],
    zoom: 11.5,
  },
];

/**
 * `<StoryMapApp catalogUrl={...} chapters={[...]} />`: text beside the map, one chapter at a time. Each chapter sets the
 * map's view, layers and time as it scrolls into place. The map sits on top on phones.
 */
export const StoryMap: Story = {
  render: () => (
    <StoryMapApp
      catalogUrl={CATALOG_URL}
      title="From the world to a park"
      subtitle="A tour of the reference catalog"
      intro="Scroll down, or use the Next buttons, to move through the story."
      outro="Data: Natural Earth (public domain), US Census Bureau, City of Boston."
      chapters={TOUR}
    />
  ),
};

/** A forecast told as a story: coarse and sharpened temperature, then gusts, from the demo weather catalog. */
export const ForecastStory: Story = {
  render: () =>
    TS_CATALOG_URL ? (
      <StoryMapApp
        catalogUrl={TS_CATALOG_URL}
        title="This week's weather"
        subtitle="Demo weather catalog"
        intro="A short tour of a forecast, from the whole country to the mountains."
        chapters={[
          {
            id: "country",
            title: "Temperature across the country",
            body: "Afternoon highs on a fine grid over the lower 48.",
            layers: ["grid-temp"],
            bounds: [-125, 24, -66.5, 49.6],
          },
          {
            id: "coarse",
            title: "A coarse forecast",
            body: "A coarse grid sees the mountains in big blocks.",
            layers: ["grid-temp-coarse"],
            center: [-106, 39.5],
            zoom: 5.2,
          },
          {
            id: "sharp",
            title: "Sharpened",
            body: "The same forecast on a grid eight times finer.",
            layers: ["grid-temp"],
            center: [-106, 39.5],
            zoom: 5.2,
          },
          {
            id: "gusts",
            title: "Wind on the plains",
            body: "Gusts pick up east of the mountains.",
            layers: ["gust"],
            center: [-99, 39],
            zoom: 4.6,
          },
        ]}
      />
    ) : (
      <div style={{ padding: "1rem", maxWidth: "40rem" }}>
        <Notice kind="info" title="Needs a dated catalog">
          Set STORYBOOK_TS_CATALOG_URL to a Portolan catalog with time-stepped items to see this story.
        </Notice>
      </div>
    ),
};

/** The embed page as this gallery serves it: the "Embed map" story on its own, ready for an iframe. */
const EMBED_PAGE = "./iframe.html?id=templates--embed-map&viewMode=story";

/**
 * `<EmbedMapApp catalogUrl={...} />`: the page other sites show in an iframe. No header; a legend, feature details and a
 * link to the full map. It opens on the view in its URL, and page scrolling passes over it.
 */
export const EmbedMap: Story = {
  render: () => (
    <EmbedMapApp
      catalogUrl={CATALOG_URL}
      title="US counties"
      layers={["boundaries/us-counties"]}
      bounds={[-125, 24, -66.9, 49.5]}
      openUrl="./index.html?path=/story/templates--catalog-explorer"
    />
  ),
};

/** The embedded map inside someone else's page, as the Embed button's code puts it there. */
export const EmbedInAPage: Story = {
  render: () => (
    <article style={{ maxWidth: "44rem", margin: "0 auto", padding: "1.5rem 1rem", fontFamily: "system-ui, sans-serif", lineHeight: 1.55 }}>
      <h1 style={{ fontSize: "1.6rem", marginTop: 0 }}>County boundaries, at a glance</h1>
      <p>A news story, a council page or a blog post can show a live map from your catalog with one line of code.</p>
      <iframe
        src={`${EMBED_PAGE}#map=3.20/38.50000/-96.50000&layers=boundaries/us-counties`}
        title="Map of US counties"
        style={{ border: 0, width: "100%", height: 450, maxWidth: "100%" }}
        loading="lazy"
        allow="fullscreen"
      />
      <p>Readers can scroll past it as usual. Two fingers, or Ctrl and the scroll wheel, move the map.</p>
    </article>
  ),
};

/** `embedUrl` on `<CatalogExplorerApp>` adds an Embed button: code for the current view, layers and time. */
export const ExplorerWithEmbed: Story = {
  render: () => (
    <CatalogExplorerApp
      catalogUrl={CATALOG_URL}
      subtitle="Portolan reference catalog"
      initialVisible={["boundaries/us-counties"]}
      syncUrl={false}
      embedUrl={EMBED_PAGE}
    />
  ),
};
