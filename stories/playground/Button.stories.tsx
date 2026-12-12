import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../../src";
import { iconArg } from "./controls";

const meta = {
  title: "Playground/Button",
  component: Button,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { children: "Add data", variant: "secondary", disabled: false },
  argTypes: {
    children: { control: "text", description: "The button's text." },
    variant: { control: "inline-radio", options: ["secondary", "primary", "quiet", "danger"] },
    icon: iconArg(),
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Change the variant, text and icon in the controls below the canvas. */
export const Playground: Story = {};

/** An icon-only button needs a name for screen readers: give it `aria-label`. */
export const IconOnly: Story = { args: { children: undefined, icon: "Settings", "aria-label": "Settings" } as never };
