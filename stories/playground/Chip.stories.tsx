import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Chip } from "../../src";
import { hidden, iconArg, storyArg } from "./controls";

type Args = Parameters<typeof Chip>[0] & { removable: boolean; clickable: boolean };

const meta = {
  title: "Playground/Chip",
  component: Chip,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { children: "temperature", kind: "neutral", size: "md", selected: false, removable: false, clickable: false },
  argTypes: {
    children: { control: "text" },
    kind: { control: "inline-radio", options: ["neutral", "brand", "info", "success", "warning", "error"] },
    size: { control: "inline-radio", options: ["sm", "md"] },
    icon: iconArg(),
    removable: storyArg("Give it a remove button (`onRemove`).", "boolean"),
    clickable: storyArg("Make it a toggle button (`onClick`).", "boolean"),
    onClick: hidden,
    onRemove: hidden,
  },
  render: ({ removable, clickable, ...args }) => <Chip {...args} onRemove={removable ? fn() : undefined} onClick={clickable ? fn() : undefined} />,
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A filter chip someone can take away. */
export const Removable: Story = { args: { kind: "info", removable: true, children: "NOAA" } };
