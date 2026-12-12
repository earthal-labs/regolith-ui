import type { Meta, StoryObj } from "@storybook/react-vite";
import { Database, Info, Layers } from "lucide-react";
import { ActionPanels } from "../../src";

const meta = { title: "Layout/ActionBar", component: ActionPanels, tags: ["autodocs"], parameters: { layout: "fullscreen" } } satisfies Meta<
  typeof ActionPanels
>;
export default meta;
type Story = StoryObj<typeof meta>;

/** ActionPanels: an action bar of tools, each opening its panel beside it (a widget controller). */
export const Playground: Story = {
  args: { label: "Tools", items: [] },
  render: () => (
    <div style={{ height: 420, display: "flex", border: "1px solid #d5dbe3" }}>
      <ActionPanels
        label="Example tools"
        items={[
          { id: "layers", label: "Layers", icon: Layers, content: <p>Layer controls go here.</p> },
          { id: "data", label: "Data", icon: Database, content: <p>Data tools go here.</p>, description: "With a description line." },
          { id: "about", label: "About", icon: Info, content: <p>Anything at all.</p> },
        ]}
      />
    </div>
  ),
};
