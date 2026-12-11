import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProgressBar } from "../../src";
import { Frame, frameWidthArg } from "./controls";

type Args = Parameters<typeof ProgressBar>[0] & { width: number; indeterminate: boolean };

const meta = {
  title: "Playground/ProgressBar",
  component: ProgressBar,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    label: "Uploading counties.parquet",
    value: 0.4,
    text: "19 of 48 MB",
    status: "progress",
    size: "md",
    hideLabel: false,
    width: 360,
    indeterminate: false,
  },
  argTypes: {
    value: { control: { type: "range", min: 0, max: 1, step: 0.01 }, description: "0 to 1. Leave it out for work of unknown length." },
    text: { control: "text" },
    status: { control: "inline-radio", options: ["progress", "success", "error"] },
    size: { control: "inline-radio", options: ["sm", "md"] },
    width: frameWidthArg,
    indeterminate: { control: "boolean", description: "Unknown length (no `value`).", table: { category: "Story frame" } },
  },
  render: ({ width, indeterminate, ...args }) => (
    <Frame width={width}>
      <ProgressBar {...args} value={indeterminate ? undefined : args.value} />
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
