import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, ConfirmDialog } from "../../src";
import { hidden, storyArg } from "./controls";

type Args = Parameters<typeof ConfirmDialog>[0] & { text: string; fail: boolean };

const meta = {
  title: "Playground/ConfirmDialog",
  component: ConfirmDialog,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: {
    kind: "danger",
    heading: "Delete this dataset?",
    text: "Air temperature and its 1,204 files go for good. Maps using it will show a gap.",
    confirmLabel: "Delete dataset",
    cancelLabel: "Cancel",
    fail: false,
    open: false,
    onClose: () => undefined,
    onConfirm: () => undefined,
  },
  argTypes: {
    kind: { control: "inline-radio", options: ["default", "danger"] },
    heading: { control: "text" },
    confirmLabel: { control: "text" },
    cancelLabel: { control: "text" },
    text: storyArg("The dialog's text (children).", "text"),
    fail: storyArg("Make the confirm action fail, to see the error.", "boolean"),
    open: hidden,
    onClose: hidden,
    onConfirm: hidden,
    children: hidden,
  },
  render: function Render({ text, fail, ...args }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button variant={args.kind === "danger" ? "danger" : "primary"} onClick={() => setOpen(true)}>
          {args.confirmLabel}
        </Button>
        <ConfirmDialog
          {...args}
          open={open}
          onClose={() => setOpen(false)}
          onConfirm={() => new Promise((resolve, reject) => setTimeout(() => (fail ? reject(new Error("The server said no.")) : resolve(undefined)), 800))}
        >
          {text}
        </ConfirmDialog>
      </>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Press the button to open it. It asks before something that can't be undone and shows the action's progress. */
export const Playground: Story = {};
