import type { Meta, StoryObj } from "@storybook/react-vite";
import { DatasetCard } from "../../src";
import { Frame, frameWidthArg, hidden, storyArg } from "./controls";

const thumb = (from: string, to: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="16" height="9" fill="url(#a)"/></svg>`,
  )}`;

type Args = Parameters<typeof DatasetCard>[0] & { tagList: string; publisherName: string; picture: boolean; footer: string; width: number };

const meta = {
  title: "Playground/DatasetCard",
  component: DatasetCard,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    title: "Air temperature, hourly forecast",
    description: "Two-metre air temperature for the contiguous US on a 3 km grid, 48 hours ahead.",
    kind: "Raster",
    layout: "grid",
    maxTags: 3,
    headingLevel: 3,
    tagList: "temperature, forecast, hourly, CONUS",
    publisherName: "Ana Ruiz",
    picture: true,
    footer: "Updated today",
    width: 300,
  },
  argTypes: {
    title: { control: "text" },
    description: { control: "text" },
    kind: { control: "select", options: ["Raster", "Vector", "Time series", "Table", "Map", ""] },
    layout: { control: "inline-radio", options: ["grid", "list"] },
    maxTags: { control: { type: "range", min: 0, max: 8 } },
    headingLevel: { control: "inline-radio", options: [2, 3, 4] },
    tagList: storyArg("Tags, separated by commas (`tags`).", "text"),
    publisherName: storyArg("Who published it (`publisher.name`). Empty hides the byline.", "text"),
    picture: storyArg("Show a thumbnail (`thumbnail`).", "boolean"),
    footer: storyArg("A line beside the byline (`meta`).", "text"),
    width: frameWidthArg,
    onOpen: hidden,
    tags: hidden,
    publisher: hidden,
    thumbnail: hidden,
    meta: hidden,
  },
  render: ({ tagList, publisherName, picture, footer, width, ...args }) => (
    <Frame width={width}>
      <DatasetCard
        {...args}
        onOpen={() => undefined}
        kind={args.kind || undefined}
        tags={tagList
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)}
        publisher={publisherName ? { name: publisherName } : undefined}
        thumbnail={picture ? thumb("#4575b4", "#d73027") : undefined}
        meta={footer ? [footer] : undefined}
      />
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Long titles and descriptions are clamped to two lines, so cards in a row stay the same size. Try a long one. */
export const Playground: Story = {};

/** The list layout: picture at the side, for a search-results list. */
export const List: Story = { args: { layout: "list", width: 720 } };
