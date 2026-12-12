import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs } from "../../../src";
import { Frame, frameWidthArg, hidden, storyArg, looseArgTypes, asStoryComponent } from "../../support/controls";

const NAMES = ["Overview", "Fields", "Data", "Files", "History", "Terms", "Sharing", "Settings"];

interface Args {
  label: string;
  count: number;
  width: number;
}

const meta = {
  title: "Components/Navigation/Tabs",
  // The story drives the component through its own args (below), so they differ from its props.
  component: asStoryComponent<Args>(Tabs),
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { label: "Dataset", count: 4, width: 480 },
  argTypes: looseArgTypes<Args>({
    count: storyArg("How many tabs (`tabs`).", { type: "range", min: 2, max: 8 }),
    width: frameWidthArg,
    tabs: hidden,
    defaultTab: hidden,
  }),
  render: ({ count, width, label }) => (
    <Frame width={width}>
      <Tabs
        label={label}
        tabs={NAMES.slice(0, count).map((n) => ({ id: n.toLowerCase(), label: n, content: <p style={{ margin: "0.75rem 0" }}>{n} goes here.</p> }))}
      />
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Switch between views of one thing; arrow keys move between tabs. Add tabs or narrow the frame to see them scroll. */
export const Playground: Story = {};
