import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { MarkdownEditor } from "../../../src";
import { SAMPLE_MARKDOWN } from "../../support/markdown";

const meta = {
  title: "Components/Inputs/MarkdownEditor",
  component: MarkdownEditor,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof MarkdownEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A tool bar for headings, emphasis, lists, links and tables (with shortcuts), and a Preview tab that renders it as `Markdown` does. */
export const Playground: Story = {
  args: { label: "Description", value: "", onChange: () => {} },
  render: function Render() {
    const [value, setValue] = useState(SAMPLE_MARKDOWN);
    return (
      <div style={{ maxInlineSize: 760 }}>
        <MarkdownEditor label="Description" value={value} onChange={setValue} hint="Use the tool bar for headings, lists, links and tables." />
      </div>
    );
  },
};
