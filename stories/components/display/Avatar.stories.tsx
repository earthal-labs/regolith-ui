import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar, AvatarGroup, Group, Stack } from "../../../src";

const meta = {
  title: "Components/Data display/Avatar",
  component: Avatar,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { name: "Ada Okafor", size: "md", shape: "circle", decorative: false, src: "" },
  argTypes: {
    size: { control: "inline-radio", options: ["xs", "sm", "md", "lg", "xl"] },
    shape: { control: "inline-radio", options: ["circle", "square"] },
    src: { control: "text", description: "Picture URL. Empty shows initials on a colour picked from the name." },
  },
} satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Type a name: the initials and colour follow it. Square suits organisations and groups. */
export const Playground: Story = {};

/** A row of people, overlapping, with a count for the rest. */
export const People: Story = {
  render: (args) => (
    <AvatarGroup
      people={["Ada Okafor", "Ben Ortiz", "Cora Lin", "Dee Singh", "Eli Park", "Fay Moss"].map((name) => ({ name }))}
      max={4}
      size={args.size}
      shape={args.shape}
    />
  ),
};

/** Five sizes; squares for organisations. Each name keeps its colour everywhere it appears. */
export const Sizes: Story = {
  render: () => (
    <Stack>
      <Group gap="md">
        {(["xs", "sm", "md", "lg", "xl"] as const).map((size) => (
          <Avatar key={size} name="Ana Ruiz" size={size} />
        ))}
      </Group>
      <Group gap="md">
        {["NOAA", "USGS", "Earthal Labs", "US Census Bureau"].map((name) => (
          <Avatar key={name} name={name} shape="square" size="lg" />
        ))}
      </Group>
    </Stack>
  ),
};
