import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, EmptyState } from "../../../src";
import { Frame, frameWidthArg, iconArg, storyArg } from "../../support/controls";

type Args = Parameters<typeof EmptyState>[0] & { text: string; withAction: boolean; width: number };

const meta = {
  title: "Components/Feedback/EmptyState",
  component: EmptyState,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { heading: "No layers yet", text: "Turn on a dataset to start.", compact: false, headingLevel: 3, withAction: true, width: 360 },
  argTypes: {
    heading: { control: "text" },
    text: storyArg("The line under the heading (children).", "text"),
    icon: iconArg("Icon in the circle above the heading."),
    headingLevel: { control: "inline-radio", options: [2, 3, 4] },
    withAction: storyArg("Show an action button (`action`).", "boolean"),
    width: frameWidthArg,
  },
  render: ({ text, withAction, width, ...args }) => (
    <Frame width={width}>
      <EmptyState {...args} action={withAction ? <Button variant="primary">Add data</Button> : undefined}>
        {text || undefined}
      </EmptyState>
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = { args: { icon: "Layers" as never } };
