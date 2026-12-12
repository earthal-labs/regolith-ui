import type { Meta, StoryObj } from "@storybook/react-vite";
import { Layers, MoreHorizontal, Settings, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Group, IconButton, Tooltip } from "../../../src";
import { iconArg } from "../../support/controls";

const meta = {
  title: "Components/Buttons/IconButton",
  component: IconButton,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { label: "Layers", icon: "Layers" as never, variant: "ghost", size: "md", disabled: false },
  argTypes: {
    label: { control: "text" },
    icon: iconArg("The icon. Give it `aria-hidden`: `label` names the button."),
    variant: { control: "inline-radio", options: ["ghost", "outline"] },
    size: { control: "inline-radio", options: ["sm", "md"] },
  },
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A square button with only an icon. `label` is required: it is the name screen readers read. */
export const Playground: Story = {};

/** `ghost` has no frame until hovered (toolbars, close buttons, row actions); `outline` sits beside framed buttons. */
export const Variants: Story = {
  render: () => (
    <Group>
      <IconButton label="Close" icon={<X size={18} aria-hidden="true" />} />
      <IconButton label="More actions" icon={<MoreHorizontal size={16} aria-hidden="true" />} />
      <IconButton label="Settings" variant="outline" icon={<Settings size={16} aria-hidden="true" />} />
      <IconButton label="Delete" variant="outline" size="sm" icon={<Trash2 size={14} aria-hidden="true" />} />
    </Group>
  ),
};

/** Wrap one in a `Tooltip` to show its label on hover and focus; `aria-pressed` makes it a toggle. */
export const WithTooltip: Story = {
  render: function Render() {
    const [on, setOn] = useState(false);
    return (
      <Group>
        <Tooltip text="Layers">
          <IconButton label="Layers" aria-pressed={on} onClick={() => setOn((v) => !v)} icon={<Layers size={16} aria-hidden="true" />} />
        </Tooltip>
      </Group>
    );
  },
};
