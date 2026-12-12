import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { NumberField } from "../../../src";
import { Frame, frameWidthArg, hidden } from "../../support/controls";

type Args = Parameters<typeof NumberField>[0] & { width: number };

const meta = {
  title: "Components/Inputs/NumberField",
  component: NumberField,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { label: "Classes", value: 5, size: "md", hint: "", disabled: false, hideLabel: false, width: 200, onCommit: fn() },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md", "lg"] }, hint: { control: "text" }, width: frameWidthArg, onCommit: hidden },
  render: function Render({ width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <NumberField {...args} onCommit={(value) => update({ value })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A number that is only committed on Enter or when the field loses focus, so half-typed values ("-", "1.") never redraw the map. */
export const Playground: Story = {};
