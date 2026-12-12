import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Banner } from "../../../src";
import { hidden, storyArg } from "../../support/controls";

type Args = Parameters<typeof Banner>[0] & { text: string; withLink: boolean; dismissible: boolean };

const meta = {
  title: "Components/Feedback/Banner",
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

/** The three tones, under a site bar: `info` and `warning` can be closed, `critical` can't. */
export const Tones: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "1rem", paddingBlock: "1rem" }}>
      <Banner link={{ label: "What's new", href: "#news" }} onDismiss={() => undefined}>
        Three new datasets were added this week.
      </Banner>
      <Banner tone="warning" link={{ label: "Details", href: "#status" }} onDismiss={() => undefined}>
        Scheduled maintenance Saturday from 8 to 10 PM. Sign-in and uploads will be unavailable.
      </Banner>
      <Banner tone="critical">Map downloads are failing. We are working on it.</Banner>
    </div>
  ),
};
