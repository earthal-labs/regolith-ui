import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "../../src";
import { Frame, frameWidthArg } from "./controls";

type Args = Parameters<typeof Skeleton>[0] & { frame: number };

const meta = {
  title: "Playground/Skeleton",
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
