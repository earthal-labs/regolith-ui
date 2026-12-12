import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Button, Panel, PanelBox, Slider } from "../../src";
import { useState } from "react";
import { Frame, frameWidthArg, hidden, storyArg } from "../support/controls";

type Args = Parameters<typeof Panel>[0] & { text: string; closable: boolean; withFooter: boolean; width: number };

const meta = {
  title: "Layout/Panel",
  component: Panel,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    heading: "Layers",
    description: "Turn layers on and off.",
    headingLevel: 2,
    collapsible: false,
    defaultCollapsed: false,
    text: "Body content scrolls when it is taller than the panel.",
    closable: true,
    withFooter: false,
    width: 340,
  },
  argTypes: {
    heading: { control: "text" },
    description: { control: "text" },
    headingLevel: { control: "inline-radio", options: [2, 3, 4, 5] },
    text: storyArg("The panel's body (children).", "text"),
    closable: storyArg("Give it a close button (`onClose`).", "boolean"),
    withFooter: storyArg("Pin a footer with an action.", "boolean"),
    width: frameWidthArg,
    onClose: hidden,
  },
  render: ({ text, closable, withFooter, width, ...args }) => (
    <Frame width={width}>
      <Panel {...args} onClose={closable ? fn() : undefined} footer={withFooter ? <Button variant="primary">Apply</Button> : undefined}>
        <p style={{ margin: 0 }}>{text}</p>
      </Panel>
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Panels stacked in a column: one with a close button and footer, one that starts collapsed. */
export const Variants: Story = {
  render: () => (
    <div style={{ display: "grid", gap: 12, maxInlineSize: 360 }}>
      <Panel
        heading="Filter"
        description="Conditions apply to the map and the table"
        onClose={() => undefined}
        footer={<Button variant="primary">Apply</Button>}
      >
        <p style={{ margin: 0 }}>Body content scrolls when it is taller than the panel.</p>
      </Panel>
      <Panel heading="Legend" collapsible defaultCollapsed>
        <p style={{ margin: 0 }}>Hidden until opened.</p>
      </Panel>
    </div>
  ),
};

/** `PanelBox`: the panel's surface with no header, for a tool that brings its own (a time slider, a legend, a chart). */
export const Box: Story = {
  render: function Render() {
    const [opacity, setOpacity] = useState(80);
    return (
      <PanelBox style={{ maxInlineSize: 320 }}>
        <Slider label="Opacity" value={opacity} onChange={setOpacity} format={(v) => `${v}%`} />
      </PanelBox>
    );
  },
};
