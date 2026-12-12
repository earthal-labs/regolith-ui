import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { useState } from "react";
import { SwatchPicker, Switch } from "../../../src";
import { hidden } from "../../support/controls";

const RAMPS = [
  { value: "viridis", label: "Viridis", swatch: "linear-gradient(90deg, #440154, #3b528b, #21918c, #5ec962, #fde725)" },
  { value: "magma", label: "Magma", swatch: "linear-gradient(90deg, #000004, #51127c, #b73779, #fc8961, #fcfdbf)" },
  { value: "blues", label: "Blues", swatch: "linear-gradient(90deg, #f7fbff, #9ecae1, #4292c6, #08519c)" },
];
const BASEMAPS = [
  { value: "light", label: "Light", swatch: "linear-gradient(135deg, #f4f4f2, #dfe3e6)" },
  { value: "dark", label: "Dark", swatch: "linear-gradient(135deg, #2b2d31, #121316)" },
  { value: "terrain", label: "Terrain", swatch: "linear-gradient(135deg, #cfe3c1, #a8c49a 50%, #e6dcc3)" },
];
const ACCENTS = [
  { value: "#2f6fde", label: "Blue", swatch: "#2f6fde" },
  { value: "#0f8a6c", label: "Green", swatch: "#0f8a6c" },
  { value: "#b3261e", label: "Red", swatch: "#b3261e" },
  { value: "#6b4fbb", label: "Purple", swatch: "#6b4fbb" },
];

const meta = {
  title: "Components/Inputs/SwatchPicker",
  component: SwatchPicker,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { label: "Colour ramp", value: "viridis", options: RAMPS, shape: "bar", showLabels: false, hideLabel: false, onChange: fn() },
  argTypes: { shape: { control: "inline-radio", options: ["tile", "bar", "circle"] }, options: hidden, onChange: hidden, anyColor: hidden, children: hidden },
  render: function Render(args) {
    const [, update] = useArgs();
    return (
      <div style={{ maxInlineSize: 360 }}>
        <SwatchPicker {...args} onChange={(value) => update({ value })} />
      </div>
    );
  },
} satisfies Meta<typeof SwatchPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One choice from a set of pictures: colour ramps, basemaps or colours. Every shape marks the chosen one the same way. */
export const Playground: Story = {};

/** `bar` for colour ramps, with a switch after the swatches. */
export const Ramps: Story = {
  render: function Render() {
    const [ramp, setRamp] = useState("viridis");
    const [reverse, setReverse] = useState(false);
    return (
      <div style={{ maxInlineSize: 360 }}>
        <SwatchPicker label="Colour ramp" shape="bar" value={ramp} onChange={setRamp} options={RAMPS}>
          <Switch label="Reverse" checked={reverse} onChange={setReverse} />
        </SwatchPicker>
      </div>
    );
  },
};

/** `tile` with names, for basemaps. */
export const Basemaps: Story = { args: { label: "Basemap", value: "light", options: BASEMAPS, shape: "tile", showLabels: true } };

/** `circle` with an "any colour" swatch that opens the system picker. */
export const Accent: Story = {
  render: function Render() {
    const [accent, setAccent] = useState("#2f6fde");
    return (
      <SwatchPicker label="Accent" shape="circle" value={accent} onChange={setAccent} options={ACCENTS} anyColor={{ value: accent, onChange: setAccent }} />
    );
  },
};
