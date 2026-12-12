import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Chip, Group, Stack, TextField } from "../../src";

const meta = {
  title: "Layout/Stack and Group",
  component: Stack,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { gap: "md", align: "stretch" },
  argTypes: {
    gap: { control: "inline-radio", options: ["none", "xs", "sm", "md", "lg", "xl"] },
    align: { control: "inline-radio", options: ["start", "center", "end", "stretch"] },
  },
} satisfies Meta<typeof Stack>;
export default meta;
type Story = StoryObj<typeof meta>;

const box = { padding: "0.6rem 0.8rem", background: "var(--rgl-accent-soft)", borderRadius: "var(--rgl-radius)" };

/** `Stack`: children one under another on the spacing scale (`--rgl-space-*`). Most panels and forms are a Stack. */
export const Playground: Story = {
  render: (args) => (
    <Stack {...args} style={{ maxInlineSize: 360 }}>
      <div style={box}>One</div>
      <div style={box}>Two</div>
      <div style={box}>Three</div>
    </Stack>
  ),
};

/** `Group`: children in a row that wraps, for buttons, chips and short fields. `justify="between"` pushes the ends apart. */
export const GroupRow: Story = {
  name: "Group",
  render: () => (
    <Stack gap="lg" style={{ maxInlineSize: 520 }}>
      <Group>
        <Chip>temperature</Chip>
        <Chip>wind</Chip>
        <Chip>hourly</Chip>
      </Group>
      <Group justify="between">
        <Button variant="quiet">Clear</Button>
        <Group>
          <Button>Cancel</Button>
          <Button variant="primary">Save</Button>
        </Group>
      </Group>
    </Stack>
  ),
};

/** A form built from both: fields in a Stack, its buttons in a Group at the end. */
export const Form: Story = {
  render: () => (
    <Stack gap="lg" style={{ maxInlineSize: 420 }}>
      <TextField label="Title" value="Summer heat index" onChange={() => {}} />
      <TextField label="Summary" value="Afternoon heat by block group." onChange={() => {}} hint="One line, shown on the dataset's card." />
      <Group justify="end">
        <Button>Cancel</Button>
        <Button variant="primary">Save</Button>
      </Group>
    </Stack>
  ),
};
