import type { Meta, StoryObj } from "@storybook/react-vite";
import { Save, Trash2, Upload } from "lucide-react";
import { ActionButton, Group } from "../../../src";
import { hidden, iconArg } from "../../support/controls";

const meta = {
  title: "Components/Buttons/ActionButton",
  component: ActionButton,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { children: "Export", variant: "secondary", busyLabel: "Exporting", successLabel: "Exported", errorLabel: "Export failed", disabled: false },
  argTypes: {
    children: { control: "text" },
    variant: { control: "inline-radio", options: ["primary", "secondary", "danger", "quiet"] },
    kind: hidden,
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

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every state: busy, done and failed, each with its own words. Set `status` to drive it yourself. */
export const States: Story = {
  render: () => (
    <Group>
      <ActionButton variant="primary" icon={<Save size={16} aria-hidden="true" />} onClick={() => wait(1500)} successLabel="Saved">
        Save
      </ActionButton>
      <ActionButton
        icon={<Upload size={16} aria-hidden="true" />}
        busyLabel="Publishing…"
        onClick={() => wait(1500).then(() => Promise.reject(new Error("no")))}
        errorLabel="Couldn't publish"
      >
        Publish
      </ActionButton>
      <ActionButton status="busy">Exporting</ActionButton>
      <ActionButton status="success" successLabel="Exported">
        Export
      </ActionButton>
      <ActionButton status="error" errorLabel="Export failed">
        Export
      </ActionButton>
      <ActionButton variant="danger" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => wait(1000)} successLabel="Removed">
        Remove
      </ActionButton>
    </Group>
  ),
};
