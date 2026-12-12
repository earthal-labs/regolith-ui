import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { SegmentedControl } from "../../../src";
import { Frame, frameWidthArg, hidden, storyArg, looseArgTypes, asStoryComponent } from "../../support/controls";

const OPTIONS = ["Metric", "Imperial", "Nautical", "Survey feet", "Degrees"];

interface Args {
  label: string;
  hideLabel: boolean;
  count: number;
  value: string;
  width: number;
}

const meta = {
  title: "Components/Inputs/SegmentedControl",
  // The story drives the component through its own args (below), so they differ from its props.
  component: asStoryComponent<Args>(SegmentedControl),
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { label: "Units", hideLabel: false, count: 2, value: "Metric", width: 0 },
  argTypes: looseArgTypes<Args>({
    count: storyArg("How many options (`options`).", { type: "range", min: 2, max: 5 }),
    value: { control: "select", options: OPTIONS },
    width: frameWidthArg,
    onChange: hidden,
    options: hidden,
  }),
  render: function Render({ count, width, ...args }) {
    const [, update] = useArgs();
    const options = OPTIONS.slice(0, count).map((o) => ({ value: o, label: o }));
    return (
      <Frame width={width}>
        <SegmentedControl {...args} options={options} onChange={(value) => update({ value })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One choice from a few. More options than the frame holds scroll sideways inside the control, never the page. */
export const Playground: Story = {};
