import type { Meta, StoryObj } from "@storybook/react-vite";
import { CopyField } from "../../../src";
import { Frame, frameWidthArg } from "../../support/controls";

type Args = Parameters<typeof CopyField>[0] & { width: number };

const meta = {
  title: "Components/Inputs/CopyField",
  component: CopyField,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { label: "Catalog URL", value: "https://example.com/catalog.json", hideLabel: false, width: 420 },
  argTypes: { width: frameWidthArg },
  render: ({ width, ...args }) => (
    <Frame width={width}>
      <CopyField {...args} />
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A read-only value with a Copy button. Focusing the field selects all of it. */
export const Playground: Story = {};
