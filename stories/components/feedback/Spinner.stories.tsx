import type { Meta, StoryObj } from "@storybook/react-vite";
import { Group, Spinner } from "../../../src";

const meta = {
  title: "Components/Feedback/Spinner",
  component: Spinner,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { size: "md", label: "Loading" },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md", "lg"] } },
} satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;

/** For short waits with no measurable progress. Its label is read by screen readers. */
export const Playground: Story = {};

/** `sm` inside buttons and fields, `md` in a panel, `lg` for a page. */
export const Sizes: Story = {
  render: () => (
    <Group gap="xl">
      <Spinner size="sm" label="Loading" />
      <Spinner />
      <Spinner size="lg" />
    </Group>
  ),
};
