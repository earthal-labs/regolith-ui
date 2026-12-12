import type { Meta, StoryObj } from "@storybook/react-vite";
import { Notice, StoryMapApp, type StoryChapter } from "../../src";
import { CATALOG_URL, TS_CATALOG_URL } from "../catalog";

const meta = { title: "Templates/StoryMapApp", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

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
