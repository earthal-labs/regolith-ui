import type { Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { Dropdown, Stack } from "../../../src";

const meta = {
  title: "Components/Overlays/Dropdown",
  component: Dropdown,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof Dropdown>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A menu button (the WAI-ARIA menu pattern): arrow keys move, Escape closes, focus returns to the button. Items can be links. */
export const Playground: Story = {
  args: { label: "Layer actions", trigger: null, items: [] },
  render: function Render() {
    const [last, setLast] = useState("nothing yet");
    return (
      <Stack align="start" style={{ minBlockSize: 200 }}>
        <Dropdown
          label="Layer actions"
          trigger={<MoreHorizontal size={16} aria-hidden="true" />}
          align="start"
          items={[
            { label: "Zoom to layer", onSelect: () => setLast("Zoom to layer") },
            { label: "Show details", onSelect: () => setLast("Show details") },
            { label: "Open the data", href: "#data" },
            { label: "Remove", onSelect: () => setLast("Remove"), disabled: true },
          ]}
        />
        <p className="rgl-muted">Chose: {last}</p>
      </Stack>
    );
  },
};
