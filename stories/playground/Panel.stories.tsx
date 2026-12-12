import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Button, Panel } from "../../src";
import { Frame, frameWidthArg, hidden, storyArg } from "./controls";

type Args = Parameters<typeof Panel>[0] & { text: string; closable: boolean; withFooter: boolean; width: number };

const meta = {
  title: "Playground/Panel",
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
