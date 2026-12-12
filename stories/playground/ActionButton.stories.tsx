import type { Meta, StoryObj } from "@storybook/react-vite";
import { ActionButton } from "../../src";
import { hidden, iconArg } from "./controls";

const meta = {
  title: "Playground/ActionButton",
  component: ActionButton,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { children: "Export", kind: "secondary", busyLabel: "Exporting", successLabel: "Exported", errorLabel: "Export failed", disabled: false },
  argTypes: {
    children: { control: "text" },
    kind: { control: "inline-radio", options: ["primary", "secondary", "danger", "quiet"] },
    status: { control: "inline-radio", options: [undefined, "idle", "busy", "success", "error"] },
    busyLabel: { control: "text" },
    successLabel: { control: "text" },
    errorLabel: { control: "text" },
    icon: iconArg(),
    onClick: hidden,
  },
} satisfies Meta<typeof ActionButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Click it: the button shows its own progress while `onClick`'s promise runs, then success. Set `status` to hold one
 * state; the next story fails.
 */
export const Playground: Story = {
  args: { icon: "Download" as never },
  render: function Render(args) {
    return <ActionButton {...args} onClick={() => new Promise((resolve) => setTimeout(resolve, 1200))} />;
  },
};

/** The same button when the work fails. */
export const Failing: Story = {
  args: { icon: "Download" as never },
  render: (args) => <ActionButton {...args} onClick={() => new Promise((_, reject) => setTimeout(() => reject(new Error("No network")), 1200))} />,
};
