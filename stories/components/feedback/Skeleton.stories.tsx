import type { Meta, StoryObj } from "@storybook/react-vite";
import { Group, Skeleton, Stack } from "../../../src";
import { Frame, frameWidthArg } from "../../support/controls";

type Args = Parameters<typeof Skeleton>[0] & { frame: number };

const meta = {
  title: "Components/Feedback/Skeleton",
  component: Skeleton,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { shape: "text", lines: 3, frame: 360 },
  argTypes: {
    shape: { control: "inline-radio", options: ["text", "rect", "circle"] },
    lines: { control: { type: "range", min: 1, max: 8 } },
    width: { control: "text" },
    height: { control: "text" },
    frame: frameWidthArg,
  },
  render: ({ frame, ...args }) => (
    <Frame width={frame}>
      <Skeleton {...args} />
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Placeholder shapes while content loads. Pick a shape; rect and circle take a width and height (e.g. 120px). */
export const Playground: Story = {};

/** A list row and a picture, as they look while loading. Match the shape of what is coming so nothing moves when it arrives. */
export const Composed: Story = {
  render: () => (
    <Stack style={{ maxInlineSize: 480 }}>
      <Group wrap={false} gap="md">
        <Skeleton shape="circle" />
        <div style={{ flex: 1 }}>
          <Skeleton lines={2} />
        </div>
      </Group>
      <Skeleton shape="rect" height={120} />
    </Stack>
  ),
};
