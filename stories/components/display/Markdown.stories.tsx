import type { Meta, StoryObj } from "@storybook/react-vite";
import { Markdown } from "../../../src";
import { SAMPLE_MARKDOWN } from "../../support/markdown";

const meta = {
  title: "Components/Data display/Markdown",
  component: Markdown,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { children: SAMPLE_MARKDOWN },
  argTypes: { children: { control: "text" } },
  render: (args) => (
    <div style={{ maxInlineSize: 760 }}>
      <Markdown {...args} />
    </div>
  ),
} satisfies Meta<typeof Markdown>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Catalog text as an item page shows it: headings, emphasis, lists, tables, quotes and links. HTML stays text and links go through `safeHref`. */
export const Playground: Story = {};
