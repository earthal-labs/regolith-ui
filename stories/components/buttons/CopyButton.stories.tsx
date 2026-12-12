import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link2 } from "lucide-react";
import { CopyButton, Group } from "../../../src";

const meta = {
  title: "Components/Buttons/CopyButton",
  component: CopyButton,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { value: "https://example.com/catalog.json", what: "Catalog URL", children: "Copy", variant: "secondary", iconOnly: false },
  argTypes: {
    value: { control: "text" },
    what: { control: "text" },
    children: { control: "text" },
    variant: { control: "inline-radio", options: ["secondary", "primary", "quiet"] },
  },
} satisfies Meta<typeof CopyButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Click it: the button turns green with a tick for two seconds. Nothing appears beside it, so nothing moves. */
export const Playground: Story = {};

/** With its own icon and words, or as a square icon in a row of data links. `value` can be a function, read at click time. */
export const Forms: Story = {
  render: () => (
    <Group>
      <CopyButton value={() => window.location.href} what="Link" icon={<Link2 size={16} aria-hidden="true" />}>
        Copy link to this view
      </CopyButton>
      <CopyButton variant="primary" value="<iframe src=…></iframe>" what="Embed code">
        Copy code
      </CopyButton>
      <CopyButton iconOnly value="https://example.com/counties.parquet" what="URL" aria-label="Copy URL for Counties" />
    </Group>
  ),
};
