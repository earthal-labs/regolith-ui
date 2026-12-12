import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { Stepper } from "../../../src";
import { Frame, frameWidthArg, hidden, storyArg, looseArgTypes, asStoryComponent } from "../../support/controls";

const STEPS = ["Source", "Check", "Details", "Sharing", "Add"].map((label) => ({ id: label.toLowerCase(), label }));

interface Args {
  count: number;
  current: number;
  complete: boolean;
  label: string;
  width: number;
}

const meta = {
  title: "Components/Navigation/Stepper",
  // The story drives the component through its own args (below), so they differ from its props.
  component: asStoryComponent<Args>(Stepper),
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { count: 4, current: 1, complete: false, label: "Add data", width: 640 },
  argTypes: looseArgTypes<Args>({
    count: storyArg("How many steps (`steps`).", { type: "range", min: 2, max: 5 }),
    current: { control: { type: "range", min: 0, max: 4 } },
    width: frameWidthArg,
    steps: hidden,
    onStepClick: hidden,
  }),
  render: function Render({ count, width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <Stepper {...args} steps={STEPS.slice(0, count)} current={Math.min(args.current, count - 1)} onStepClick={(current) => update({ current })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Where someone is in a multi-step task; done steps can be clicked to go back. On phones only the current step keeps its label. */
export const Playground: Story = {};
