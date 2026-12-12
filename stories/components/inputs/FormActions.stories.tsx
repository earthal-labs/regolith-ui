import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { FormActions } from "../../../src";

const meta = {
  title: "Components/Inputs/FormActions",
  component: FormActions,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { saveLabel: "Save", cancelLabel: "Cancel", disabled: false, cancelDisabled: false, onCancel: fn() },
  render: (args) => (
    <div style={{ maxInlineSize: 520 }}>
      <FormActions {...args} onSave={() => new Promise((r) => setTimeout(r, 800))} />
    </div>
  ),
} satisfies Meta<typeof FormActions>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Press Save: it spins while the promise runs, then says Saved. */
export const Playground: Story = {};

/** A read-only form ends with one button that closes it. */
export const ReadOnly: Story = { args: { cancelLabel: "Close" }, render: (args) => <FormActions {...args} /> };
