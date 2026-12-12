import type { Meta, StoryObj } from "@storybook/react-vite";
import { EmbedMapApp } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Templates/EmbedMapApp", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The embed page as this gallery serves it: the "Embed map" story on its own, ready for an iframe. */
const EMBED_PAGE = "./iframe.html?id=templates-embedmapapp--embed-map&viewMode=story";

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
