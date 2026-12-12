import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { TextField } from "../../src";
import { Frame, frameWidthArg, hidden, iconArg } from "./controls";

type Args = Parameters<typeof TextField>[0] & { width: number };

const meta = {
  title: "Playground/TextField",
  component: TextField,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    label: "Catalog URL",
    value: "https://data.example.com/catalog.json",
    hint: "The root catalog.json of a Portolan catalog.",
    placeholder: "https://…",
    status: "idle",
    message: "",
    type: "url",
    loading: false,
    required: false,
    disabled: false,
    readOnly: false,
    hideLabel: false,
    width: 360,
    onChange: fn(),
  },
  argTypes: {
    value: { control: "text" },
    hint: { control: "text" },
    message: { control: "text", description: "Shown under the field in the status colour (with `status`)." },
    status: { control: "inline-radio", options: ["idle", "valid", "warning", "invalid"] },
    type: { control: "select", options: ["text", "url", "email", "search", "password", "number"] },
    prefix: iconArg("Icon or text inside the field, before the value."),
    suffix: { control: "text", description: "Text inside the field, after the value (a unit or file extension)." },
    width: frameWidthArg,
    onChange: hidden,
    onBlur: hidden,
  },
  render: function Render({ width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <TextField {...args} onChange={(value) => update({ value })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Type in the field, or change its state in the controls: hint, message, status, loading, prefix and suffix. */
export const Playground: Story = {};

/** The error state, with its message. */
export const Invalid: Story = { args: { label: "Notify", value: "ana@", type: "email", hint: "", status: "invalid", message: "Enter a whole email address." } };
