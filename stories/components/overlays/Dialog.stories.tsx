import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, Dialog, Group } from "../../../src";

const meta = {
  title: "Components/Overlays/Dialog",
  component: Dialog,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A modal on the native `<dialog>` element: focus moves in and back out, Escape and the close button close it, and the
 * page behind can't be reached. On phones it rises from the bottom as a sheet.
 */
export const Playground: Story = {
  args: { open: false, onClose: () => {}, heading: "About this map", children: null },
  render: function Render() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>About this map</Button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          heading="About this map"
          size="sm"
          footer={
            <Group justify="end">
              <Button onClick={() => setOpen(false)}>Close</Button>
            </Group>
          }
        >
          <p>Data comes straight from a Portolan catalog: no server in between.</p>
        </Dialog>
      </>
    );
  },
};
