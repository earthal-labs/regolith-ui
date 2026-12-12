import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { SearchBox } from "../../../src";
import { Frame, frameWidthArg, hidden } from "../../support/controls";

type Args = Parameters<typeof SearchBox>[0] & { width: number };

const meta = {
  title: "Components/Inputs/SearchBox",
  component: SearchBox,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { label: "Search datasets", value: "", placeholder: "Search datasets, places, variables", hideLabel: true, width: 420, onChange: fn() },
  argTypes: { width: frameWidthArg, onChange: hidden },
  render: function Render({ width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <SearchBox {...args} onChange={(value) => update({ value })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A search field with a clear button. Its label is for screen readers unless `hideLabel` is off. */
export const Playground: Story = {};
