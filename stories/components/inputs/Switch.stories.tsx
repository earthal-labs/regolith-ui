import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { useState } from "react";
import { Stack, Switch } from "../../../src";
import { fn } from "storybook/test";
import { hidden } from "../../support/controls";

const meta = {
  title: "Components/Inputs/Switch",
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

/** A column of settings that apply at once. A disabled switch keeps its label readable. */
export const Settings: Story = {
  render: function Render() {
    const [labels, setLabels] = useState(true);
    const [cluster, setCluster] = useState(false);
    return (
      <Stack gap="sm">
        <Switch checked={labels} onChange={setLabels} label="Show labels" />
        <Switch checked={cluster} onChange={setCluster} label="Cluster points" />
        <Switch checked={false} onChange={() => {}} label="Unavailable" disabled />
      </Stack>
    );
  },
};
