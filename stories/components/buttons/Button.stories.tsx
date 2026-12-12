import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, Download, Plus, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, Group, Stack } from "../../../src";
import { iconArg } from "../../support/controls";

const meta = {
  title: "Components/Buttons/Button",
  component: Button,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { children: "Add data", variant: "secondary", size: "md", loading: false, fullWidth: false, disabled: false },
  argTypes: {
    children: { control: "text", description: "The button's text." },
    variant: { control: "inline-radio", options: ["secondary", "primary", "quiet", "danger", "link"] },
    size: { control: "inline-radio", options: ["sm", "md", "lg"] },
    icon: iconArg(),
    iconEnd: iconArg("Icon shown after the text."),
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Change the variant, size, text and icons in the controls. */
export const Playground: Story = {};

/** One `primary` action per view, `secondary` for the rest, `quiet` for low-key actions, `danger` to delete. */
export const Variants: Story = {
  render: () => (
    <Group>
      <Button variant="primary">Save map</Button>
      <Button>Cancel</Button>
      <Button variant="quiet">Learn more</Button>
      <Button variant="danger">Delete</Button>
    </Group>
  ),
};

/** `sm` for dense rows and toolbars, `md` everywhere else, `lg` for a page's main call to action. */
export const Sizes: Story = {
  render: () => (
    <Group align="center">
      <Button size="sm">Small</Button>
      <Button>Medium</Button>
      <Button size="lg" variant="primary">
        Large
      </Button>
    </Group>
  ),
};

/** `icon` goes before the label and `iconEnd` after it; the button lines both up with the text. */
export const WithIcons: Story = {
  render: () => (
    <Group>
      <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />}>
        Add data
      </Button>
      <Button icon={<Download size={16} aria-hidden="true" />}>Download</Button>
      <Button variant="quiet" icon={<Share2 size={16} aria-hidden="true" />}>
        Share
      </Button>
      <Button iconEnd={<ChevronDown size={16} aria-hidden="true" />}>Export</Button>
    </Group>
  ),
};

/** `loading` swaps the icon for a spinner, marks the button busy and ignores clicks. For work that reports its own result, use `ActionButton`. */
export const Loading: Story = {
  render: function Render() {
    const [busy, setBusy] = useState(false);
    const run = () => {
      setBusy(true);
      setTimeout(() => setBusy(false), 1500);
    };
    return (
      <Group>
        <Button variant="primary" loading={busy} onClick={run}>
          {busy ? "Publishing" : "Publish"}
        </Button>
        <Button loading>Saving</Button>
      </Group>
    );
  },
};

/** Disabled, toggled (`aria-pressed`) and full width. */
export const States: Story = {
  render: function Render() {
    const [on, setOn] = useState(true);
    return (
      <Stack style={{ inlineSize: 320 }}>
        <Group>
          <Button aria-pressed={on} onClick={() => setOn((v) => !v)}>
            Labels {on ? "on" : "off"}
          </Button>
          <Button disabled>Disabled</Button>
          <Button variant="danger" disabled icon={<Trash2 size={16} aria-hidden="true" />}>
            Delete
          </Button>
        </Group>
        <Button variant="primary" fullWidth>
          Show 24 datasets
        </Button>
      </Stack>
    );
  },
};

/** `link`: an action inside text or a list, such as "Clear all" in a filter or a date to jump to. It is still a button. */
export const Link: Story = {
  render: () => (
    <p style={{ margin: 0, fontFamily: "var(--rgl-font)" }}>
      3 filters on.{" "}
      <Button variant="link" size="sm">
        Clear all
      </Button>
    </p>
  ),
};
