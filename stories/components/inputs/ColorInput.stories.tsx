import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { useState } from "react";
import { ColorInput, Group } from "../../../src";
import { Frame, frameWidthArg, hidden } from "../../support/controls";

type Args = Parameters<typeof ColorInput>[0] & { width: number };

const meta = {
  title: "Components/Inputs/ColorInput",
  component: ColorInput,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { label: "Fill", value: "#2f6fde", size: "md", swatchOnly: false, disabled: false, hideLabel: false, width: 220, onChange: fn() },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md", "lg"] }, width: frameWidthArg, onChange: hidden },
  render: function Render({ width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <ColorInput {...args} onChange={(value) => update({ value })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The system colour picker in a field box, with the hex value beside the swatch. */
export const Playground: Story = {};

/** `swatchOnly` for a colour in a row (a legend or a category list); the label stays for screen readers. */
export const SwatchOnly: Story = {
  render: function Render() {
    const [colors, setColors] = useState(["#1b9e77", "#d95f02", "#7570b3"]);
    return (
      <Group>
        {colors.map((c, i) => (
          <ColorInput key={i} swatchOnly label={`Class ${i + 1} colour`} value={c} onChange={(v) => setColors((all) => all.map((x, j) => (j === i ? v : x)))} />
        ))}
      </Group>
    );
  },
};
