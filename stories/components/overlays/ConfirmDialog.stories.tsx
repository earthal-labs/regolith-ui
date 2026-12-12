import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Checkbox, ConfirmDialog, Stack, Switch } from "../../../src";
import { hidden, storyArg } from "../../support/controls";

type Args = Parameters<typeof ConfirmDialog>[0] & { text: string; fail: boolean };

const meta = {
  title: "Components/Overlays/ConfirmDialog",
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
    confirmText: { control: "text" },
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

/** `onConfirm` may return a promise: the dialog stays busy while it runs, and a rejection shows why and keeps it open. */
export const WhenItFails: Story = {
  render: function Render() {
    const [open, setOpen] = useState(false);
    const [fail, setFail] = useState(true);
    return (
      <Stack align="start">
        <Switch checked={fail} onChange={setFail} label="Make the delete fail" />
        <Button variant="danger" onClick={() => setOpen(true)} icon={<Trash2 size={16} aria-hidden="true" />}>
          Delete dataset
        </Button>
        <ConfirmDialog
          open={open}
          onClose={() => setOpen(false)}
          kind="danger"
          heading="Delete this dataset?"
          confirmLabel="Delete dataset"
          onConfirm={async () => {
            await new Promise((r) => setTimeout(r, 1200));
            if (fail) throw new Error("The bucket refused the delete (403).");
          }}
        >
          <p>Air temperature and its 1,204 files go for good. Maps using it will show a gap.</p>
        </ConfirmDialog>
      </Stack>
    );
  },
};

/** `confirmText`: for the biggest steps, the reader types a word (the site's name) before the confirm button turns on. */
export const TypeToConfirm: Story = {
  render: function Render() {
    const [open, setOpen] = useState(false);
    const [data, setData] = useState(false);
    return (
      <>
        <Button variant="danger" onClick={() => setOpen(true)} icon={<Trash2 size={16} aria-hidden="true" />}>
          Delete site
        </Button>
        <ConfirmDialog
          open={open}
          onClose={() => setOpen(false)}
          kind="danger"
          heading="Delete this site?"
          confirmLabel="Delete site"
          confirmText="weather-prod"
          onConfirm={() => new Promise((r) => setTimeout(r, 800))}
        >
          <p>Everyone loses access, and every resource of weather-prod is removed. This can&rsquo;t be undone.</p>
          <Checkbox label="Also delete the catalog and its data" checked={data} onChange={setData} />
        </ConfirmDialog>
      </>
    );
  },
};
