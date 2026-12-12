import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar, Card } from "../../../src";
import dashboard from "../../assets/gallery/dashboard.jpg";
import portal from "../../assets/gallery/portal.jpg";
import wind from "../../assets/gallery/wind.jpg";
import { Frame, frameWidthArg, hidden, storyArg } from "../../support/controls";

const WIND =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f6c453"/><stop offset=".55" stop-color="#d9622b"/><stop offset="1" stop-color="#5a1f6b"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><g fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"><path d="M20 40q40-14 80 0"/><path d="M150 70q40-14 80 0"/><path d="M60 120q40-14 80 0"/><path d="M200 140q40-14 80 0"/></g></svg>`,
  );

type Args = Parameters<typeof Card>[0] & { body: string; picture: boolean; link: boolean; width: number };

const meta = {
  title: "Components/Data display/Card",
  component: Card,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    title: "Wind and gusts",
    eyebrow: "Time series",
    body: "Wind speed, direction and gusts at 10 m, hourly.",
    footer: "Updated today",
    headingLevel: 3,
    picture: true,
    link: true,
    width: 300,
  },
  argTypes: {
    title: { control: "text" },
    eyebrow: { control: "text" },
    footer: { control: "text" },
    headingLevel: { control: "inline-radio", options: [2, 3, 4] },
    body: storyArg("The card's text (children).", "text"),
    picture: storyArg("Show a picture (`image`).", "boolean"),
    link: storyArg("Make the whole card a link (`href`).", "boolean"),
    width: frameWidthArg,
    image: hidden,
    imageAlt: hidden,
    href: hidden,
    onClick: hidden,
    children: hidden,
  },
  render: ({ body, picture, link, width, ...args }) => (
    <Frame width={width}>
      <Card
        {...args}
        eyebrow={args.eyebrow || undefined}
        footer={args.footer || undefined}
        image={picture ? WIND : undefined}
        imageAlt=""
        href={link ? "#wind" : undefined}
      >
        {body || undefined}
      </Card>
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A picture, a title and a few lines, as a link or a plain box. */
export const Playground: Story = {};

/** Cards in a grid: a link, a button, and one with only text. The whole card is one target; its title names it. */
export const Grid: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(15rem, 1fr))", gap: 16, maxInlineSize: 1040 }}>
      <Card
        title="City open data"
        href="#cards"
        image={portal}
        eyebrow="Site"
        footer={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Avatar name="Ada Okafor" size="sm" decorative /> Ada Okafor · Updated today
          </span>
        }
      >
        Maps and data for residents, with a page for every dataset.
      </Card>
      <Card title="Wind this week" href="#cards" image={wind} eyebrow="Web map" footer="Published this week">
        Hourly wind over temperature, ready to share.
      </Card>
      <Card title="Parks dashboard" onClick={() => {}} image={dashboard} eyebrow="Dashboard" footer="Published in 2026">
        Headline figures and charts that follow the map.
      </Card>
      <Card title="A card without a picture" eyebrow="Note">
        Cards don&rsquo;t need a link or an image. This one only holds text.
      </Card>
    </div>
  ),
};

/** `media` takes any element in the picture's place, such as a live map preview or a chart; `CardLink` makes the whole card open something. */
export const WithMedia: Story = {
  render: () => (
    <div style={{ maxInlineSize: 300 }}>
      <Card
        title="Air temperature"
        eyebrow="Raster"
        media={
          <div
            aria-hidden="true"
            style={{ inlineSize: "100%", blockSize: "100%", background: "linear-gradient(90deg, #313695, #74add1, #fee090, #f46d43, #a50026)" }}
          />
        }
        footer="Updated hourly"
        onClick={() => undefined}
      >
        2 m air temperature for the lower 48 states.
      </Card>
    </div>
  ),
};
