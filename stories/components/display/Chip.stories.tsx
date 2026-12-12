import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { useState } from "react";
import { Avatar, Chip, Group, Stack } from "../../../src";
import { hidden, iconArg, storyArg } from "../../support/controls";

type Args = Parameters<typeof Chip>[0] & { removable: boolean; clickable: boolean };

const meta = {
  title: "Components/Data display/Chip",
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

/** Tags, toggles, removable filters and statuses. Meaning never rests on colour alone: the words say it. */
export const Uses: Story = {
  render: function Render() {
    const [on, setOn] = useState(["forecast"]);
    const [filters, setFilters] = useState(["NOAA", "Raster", "temperature"]);
    const toggle = (t: string) => setOn((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]));
    return (
      <Stack>
        <Group gap="xs">
          <Chip>temperature</Chip>
          <Chip size="sm">hourly</Chip>
          <Chip icon={<Avatar name="NOAA" size="xs" shape="square" decorative />}>NOAA</Chip>
        </Group>
        <Group gap="xs">
          {["forecast", "observed", "satellite"].map((t) => (
            <Chip key={t} onClick={() => toggle(t)} selected={on.includes(t)}>
              {t}
            </Chip>
          ))}
        </Group>
        <Group gap="xs">
          {filters.map((f) => (
            <Chip key={f} kind="brand" onRemove={() => setFilters((s) => s.filter((x) => x !== f))}>
              {f}
            </Chip>
          ))}
        </Group>
        <Group gap="xs">
          <Chip kind="success">Live</Chip>
          <Chip kind="warning">Stale</Chip>
          <Chip kind="error">Failed</Chip>
          <Chip kind="info">Draft</Chip>
        </Group>
      </Stack>
    );
  },
};
