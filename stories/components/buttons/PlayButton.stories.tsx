import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { PlayButton } from "../../../src";
import { hidden } from "../../support/controls";

const meta = {
  title: "Components/Buttons/PlayButton",
  component: PlayButton,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { playing: false, disabled: false, onToggle: fn() },
  argTypes: { onToggle: hidden },
  render: function Render(args) {
    const [{ playing }, update] = useArgs();
    return <PlayButton {...args} onToggle={() => update({ playing: !playing })} />;
  },
} satisfies Meta<typeof PlayButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Play and pause for anything that animates through time. The time sliders use it; use it for your own players too. */
export const Playground: Story = {};
