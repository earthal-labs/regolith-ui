import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { Slider } from "../../../src";
import { Frame, frameWidthArg, hidden } from "../../support/controls";

type Args = Parameters<typeof Slider>[0] & { width: number };

const meta = {
  title: "Components/Inputs/Slider",
  component: Slider,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    label: "Opacity",
    value: 80,
    min: 0,
    max: 100,
    step: 5,
    disabled: false,
    hideLabel: false,
    width: 280,
    format: (v: number) => `${v}%`,
    onChange: fn(),
  },
  argTypes: { width: frameWidthArg, format: hidden, onChange: hidden },
  render: function Render({ width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <Slider {...args} onChange={(value) => update({ value })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A number on a range, with its value in words beside the track (`format`), which screen readers read too. */
export const Playground: Story = {};
