import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Banner } from "../../src";
import { hidden, storyArg } from "./controls";

type Args = Parameters<typeof Banner>[0] & { text: string; withLink: boolean; dismissible: boolean };

const meta = {
  title: "Playground/Banner",
  component: Banner,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  args: {
    tone: "warning",
    text: "Scheduled maintenance Saturday from 8 to 10 PM. Sign-in and uploads will be unavailable.",
    withLink: true,
    dismissible: true,
    fluid: false,
    children: null,
  },
  argTypes: {
    tone: { control: "inline-radio", options: ["info", "warning", "critical"] },
    text: storyArg("The message (children).", "text"),
    withLink: storyArg("Add a Details link (`link`).", "boolean"),
    dismissible: storyArg("Let people close it (`onDismiss`).", "boolean"),
    children: hidden,
    link: hidden,
    onDismiss: hidden,
  },
  render: ({ text, withLink, dismissible, ...args }) => (
    <Banner {...args} link={withLink ? { label: "Details", href: "#details" } : undefined} onDismiss={dismissible ? fn() : undefined}>
      {text}
    </Banner>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A site-wide message under the top bar. Critical banners can't be closed. */
export const Playground: Story = {};
