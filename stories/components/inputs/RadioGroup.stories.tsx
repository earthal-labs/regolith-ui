import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { Building2, Globe, Lock } from "lucide-react";
import { RadioGroup } from "../../../src";
import { hidden } from "../../support/controls";

const LEVELS = [
  { value: "private", label: "Only me", description: "Nobody else can find it.", media: <Lock size={16} aria-hidden="true" /> },
  { value: "org", label: "Organization", description: "Everyone signed in to this site.", media: <Building2 size={16} aria-hidden="true" /> },
  { value: "public", label: "Everyone", description: "Anyone with the link, signed in or not.", media: <Globe size={16} aria-hidden="true" /> },
];

const meta = {
  title: "Components/Inputs/RadioGroup",
  component: RadioGroup,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    label: "Who can see it",
    value: "org",
    options: LEVELS,
    variant: "cards",
    size: "md",
    inline: false,
    disabled: false,
    hideLabel: false,
    onChange: fn(),
  },
  argTypes: {
    variant: { control: "inline-radio", options: ["list", "cards"] },
    size: { control: "inline-radio", options: ["sm", "md"] },
    options: hidden,
    onChange: hidden,
  },
  render: function Render(args) {
    const [, update] = useArgs();
    return (
      <div style={{ maxInlineSize: 420 }}>
        <RadioGroup {...args} onChange={(value) => update({ value })} />
      </div>
    );
  },
} satisfies Meta<typeof RadioGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One choice from a few. `cards` gives each option room for an icon and a line of explanation. */
export const Playground: Story = {};

/** `list`: plain radio buttons, for short options in a filter or a tool panel. */
export const List: Story = {
  args: {
    label: "Match",
    value: "all",
    variant: "list",
    inline: true,
    options: [
      { value: "all", label: "All conditions" },
      { value: "any", label: "Any condition" },
    ],
  },
};
