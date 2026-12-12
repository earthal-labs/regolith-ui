import type { Meta, StoryObj } from "@storybook/react-vite";
import { Spinner } from "../../src";

const meta = {
  title: "Playground/Spinner",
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
