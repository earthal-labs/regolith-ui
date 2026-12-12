import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar, AvatarGroup } from "../../src";

const meta = {
  title: "Playground/Avatar",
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
export const Group: Story = {
  render: (args) => (
    <AvatarGroup
      people={["Ada Okafor", "Ben Ortiz", "Cora Lin", "Dee Singh", "Eli Park", "Fay Moss"].map((name) => ({ name }))}
      max={4}
      size={args.size}
      shape={args.shape}
    />
  ),
};
