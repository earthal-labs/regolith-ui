import type { Meta, StoryObj } from "@storybook/react-vite";
import { Expandable, Markdown } from "../../../src";

const LONG = Array.from(
  { length: 6 },
  (_, i) =>
    `Paragraph ${i + 1}. Hourly 2 m air temperature for the contiguous United States, on a 3 km grid, from a seven-day ensemble forecast refreshed every morning. Values are in degrees Fahrenheit.`,
).join("\n\n");

const meta = {
  title: "Components/Data display/Expandable",
  component: Expandable,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { height: "8rem", fit: "fixed", children: null },
  argTypes: { fit: { control: "inline-radio", options: ["fixed", "max"] }, children: { control: false } },
  render: (args) => (
    <div style={{ maxInlineSize: 560 }}>
      <Expandable {...args}>
        <Markdown>{LONG}</Markdown>
      </Expandable>
    </div>
  ),
} satisfies Meta<typeof Expandable>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Long text fades out at the bottom with a View more button that opens it fully. */
export const Playground: Story = {};

/** With `fit="max"`, short text takes only the room it needs and shows no button. */
export const ShortText: Story = {
  args: { fit: "max" },
  render: (args) => (
    <div style={{ maxInlineSize: 560 }}>
      <Expandable {...args}>
        <p>Hourly 2 m air temperature for the contiguous United States.</p>
      </Expandable>
    </div>
  ),
};
