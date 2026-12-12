import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { Switch } from "../../src";
import { fn } from "storybook/test";
import { hidden } from "./controls";

const meta = {
  title: "Playground/Switch",
  component: Switch,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { label: "Show labels", checked: true, disabled: false, onChange: fn() },
  argTypes: { label: { control: "text" }, onChange: hidden },
  render: function Render(args) {
    const [, update] = useArgs();
    return <Switch {...args} onChange={(checked) => update({ checked })} />;
  },
} satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
