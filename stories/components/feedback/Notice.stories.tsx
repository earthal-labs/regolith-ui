import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Loader, Notice, Stack } from "../../../src";
import { Frame, frameWidthArg, hidden, storyArg } from "../../support/controls";

type Args = Parameters<typeof Notice>[0] & { text: string; dismissible: boolean; width: number };

const meta = {
  title: "Components/Feedback/Notice",
  component: Notice,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { kind: "warning", title: "Large file", text: "This file is 120 MB; download it instead.", dismissible: false, announce: false, width: 420 },
  argTypes: {
    kind: { control: "inline-radio", options: ["info", "success", "warning", "error"] },
    title: { control: "text" },
    text: storyArg("The notice's text (children).", "text"),
    dismissible: storyArg("Give it a close button (`onDismiss`).", "boolean"),
    width: frameWidthArg,
    onDismiss: hidden,
  },
  render: ({ text, dismissible, width, ...args }) => (
    <Frame width={width}>
      <Notice {...args} onDismiss={dismissible ? fn() : undefined}>
        {text}
      </Notice>
    </Frame>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** The four kinds. Only `error` and `warning` interrupt screen readers; set `announce={false}` on ones that are there from the start. */
export const Kinds: Story = {
  render: () => (
    <Stack gap="sm" style={{ maxInlineSize: 520 }}>
      <Notice kind="info" title="Information" announce={false}>
        The catalog has 12 collections.
      </Notice>
      <Notice kind="success" title="Saved" announce={false}>
        Your view was saved.
      </Notice>
      <Notice kind="warning" title="Large file" announce={false}>
        This file is 120 MB; download it instead.
      </Notice>
      <Notice kind="error" title="Couldn't load" announce={false}>
        HTTP 404
      </Notice>
    </Stack>
  ),
};

/** `Loader`: a labelled spinner for a short wait inside a panel. Use `Skeleton` for content whose shape is known. */
export const LoaderInline: Story = { name: "Loader", render: () => <Loader label="Reading data" /> };
