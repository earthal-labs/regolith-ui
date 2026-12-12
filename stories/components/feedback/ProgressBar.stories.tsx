import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { ProgressBar, Stack } from "../../../src";
import { Frame, frameWidthArg } from "../../support/controls";

type Args = Parameters<typeof ProgressBar>[0] & { width: number; indeterminate: boolean };

const meta = {
  title: "Components/Feedback/ProgressBar",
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

/** Determinate, of unknown length, finished and failed. The hairline `sm` size sits inside cards and headers. */
export const States: Story = {
  render: function Render() {
    const [v, setV] = useState(0.18);
    useEffect(() => {
      const t = setInterval(() => setV((x) => (x >= 1 ? 0.05 : Math.min(1, x + 0.07))), 600);
      return () => clearInterval(t);
    }, []);
    return (
      <Stack gap="lg" style={{ maxInlineSize: 420 }}>
        <ProgressBar label="Uploading counties.parquet" value={v} text={`${Math.round(v * 48)} of 48 MB`} />
        <ProgressBar label="Building map tiles" />
        <ProgressBar label="Ingest finished" value={1} status="success" text="12 files" />
        <ProgressBar label="Export failed at" value={0.62} status="error" />
        <ProgressBar label="Loading layer" hideLabel size="sm" />
      </Stack>
    );
  },
};
