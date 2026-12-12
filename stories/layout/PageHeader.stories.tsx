import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { Button, PageHeader } from "../../src";

const meta = {
  title: "Layout/PageHeader",
  component: PageHeader,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { title: "My content", count: 12, level: 1 },
  argTypes: { title: { control: "text" }, level: { control: "inline-radio", options: [1, 2, 3] } },
} satisfies Meta<typeof PageHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The top of every portal page: its title, a count, and the page's main action at the right. */
export const Playground: Story = {
  render: (args) => (
    <PageHeader
      {...args}
      actions={
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />}>
          Add content
        </Button>
      }
    />
  ),
};
