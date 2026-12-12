import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Notice } from "../../src";
import { Frame, frameWidthArg, hidden, storyArg } from "./controls";

type Args = Parameters<typeof Notice>[0] & { text: string; dismissible: boolean; width: number };

const meta = {
  title: "Playground/Notice",
  component: Notice,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { kind: "warning", title: "Large file", text: "This file is 120 MB; download it instead.", dismissible: false, announce: false, width: 420 },
  argTypes: {
    kind: { control: "inline-radio", options: ["info", "success", "warning", "error"] },
    title: { control: "text" },
    text: storyArg("The notice's text (children).", "text"),
    dismissible: storyArg("Give it a close button (`onDismiss`).", "boolean"),
    width: frameWidthArg,
    onDismiss: hidden,
  },
  render: ({ text, dismissible, width, ...args }) => (
    <Frame width={width}>
      <Notice {...args} onDismiss={dismissible ? fn() : undefined}>
        {text}
      </Notice>
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
