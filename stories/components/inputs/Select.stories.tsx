import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { useState } from "react";
import { Select, Stack } from "../../../src";
import { Frame, frameWidthArg, hidden } from "../../support/controls";

const SORTS = [
  { value: "updated", label: "Recently updated" },
  { value: "title", label: "Title, A to Z" },
  { value: "size", label: "Largest first" },
];

type Args = Parameters<typeof Select>[0] & { width: number };

const meta = {
  title: "Components/Inputs/Select",
  component: Select,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    label: "Sort by",
    value: "updated",
    options: SORTS,
    size: "md",
    hint: "",
    required: false,
    disabled: false,
    hideLabel: false,
    width: 280,
    onChange: fn(),
  },
  argTypes: {
    size: { control: "inline-radio", options: ["sm", "md", "lg"] },
    hint: { control: "text" },
    options: hidden,
    width: frameWidthArg,
    onChange: hidden,
  },
  render: function Render({ width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <Select {...args} onChange={(value) => update({ value })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A native select in the same box as `TextField`: same sizes, label, hint and message. */
export const Playground: Story = {};

/** `sm` in tool panels, `md` in forms, `lg` in a page toolbar beside a large search box. */
export const Sizes: Story = {
  render: function Render() {
    const [v, setV] = useState("updated");
    return (
      <Stack gap="md" style={{ maxInlineSize: 280 }}>
        <Select label="Small" size="sm" value={v} onChange={setV} options={SORTS} />
        <Select label="Medium" value={v} onChange={setV} options={SORTS} />
        <Select label="Large" size="lg" value={v} onChange={setV} options={SORTS} />
      </Stack>
    );
  },
};

/** Options can be grouped. */
export const Groups: Story = {
  render: function Render() {
    const [v, setV] = useState("parcels");
    return (
      <div style={{ maxInlineSize: 280 }}>
        <Select
          label="Layer"
          value={v}
          onChange={setV}
          options={[
            {
              group: "Vector",
              options: [
                { value: "parcels", label: "Parcels" },
                { value: "roads", label: "Roads" },
              ],
            },
            {
              group: "Raster",
              options: [
                { value: "temp", label: "Air temperature" },
                { value: "dem", label: "Elevation" },
              ],
            },
          ]}
        />
      </div>
    );
  },
};
