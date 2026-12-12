import type { Meta, StoryObj } from "@storybook/react-vite";
import { Download, Layers } from "lucide-react";
import { Group, IconButton, Tooltip } from "../../../src";

const meta = {
  title: "Components/Overlays/Tooltip",
  component: Tooltip,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
} satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A short hint on hover and keyboard focus, linked with `aria-describedby`. Escape hides it. The button keeps its own name. */
export const Playground: Story = {
  args: { text: "Layers", children: <span /> },
  render: () => (
    <Group gap="lg" style={{ paddingBlock: 40 }}>
      <Tooltip text="Layers">
        <IconButton label="Layers" icon={<Layers size={18} aria-hidden="true" />} />
      </Tooltip>
      <Tooltip text="Download what's in view" placement="bottom">
        <IconButton label="Download" variant="outline" icon={<Download size={16} aria-hidden="true" />} />
      </Tooltip>
    </Group>
  ),
};
