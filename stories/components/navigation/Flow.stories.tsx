import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button, Flow, Stack, PanelBox } from "../../../src";

const meta = {
  title: "Components/Navigation/Flow",
  component: Flow,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof Flow>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A list that drills into a detail view and back, inside one panel. The list keeps its search and scroll while hidden. */
export const Playground: Story = {
  args: { detail: null, onBack: () => {}, children: null },
  render: function Render() {
    const [open, setOpen] = useState<string | null>(null);
    return (
      <PanelBox style={{ maxInlineSize: 360 }}>
        <Flow detail={open ? <p>Everything about {open}.</p> : null} detailTitle={open ?? undefined} onBack={() => setOpen(null)} backLabel="All layers">
          <Stack gap="xs">
            {["Counties", "Rivers", "Parks"].map((n) => (
              <Button
                key={n}
                variant="quiet"
                fullWidth
                style={{ justifyContent: "space-between" }}
                onClick={() => setOpen(n)}
                iconEnd={<ChevronRight size={16} aria-hidden="true" className="rgl-mirror" />}
              >
                {n}
              </Button>
            ))}
          </Stack>
        </Flow>
      </PanelBox>
    );
  },
};
