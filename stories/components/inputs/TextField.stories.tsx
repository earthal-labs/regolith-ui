import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { Globe, Link2 } from "lucide-react";
import { useState } from "react";
import { Stack, TextField } from "../../../src";
import { Frame, frameWidthArg, hidden, iconArg } from "../../support/controls";

type Args = Parameters<typeof TextField>[0] & { width: number };

const meta = {
  title: "Components/Inputs/TextField",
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

/** Every state a field can be in: hint, required, checking, valid, warning, invalid and disabled. */
export const States: Story = {
  render: function Render() {
    const [url, setUrl] = useState("https://data.example.com/catalog.json");
    const [id, setId] = useState("air-temperature");
    const [slug, setSlug] = useState("Air Temperature!");
    const checking = url.length > 0 && !url.endsWith(".json");
    return (
      <Stack gap="lg" style={{ maxInlineSize: 420 }}>
        <TextField
          label="Catalog URL"
          hint="The root catalog.json of a Portolan catalog."
          value={url}
          onChange={setUrl}
          prefix={<Link2 size={16} aria-hidden="true" />}
          loading={checking}
          status={checking ? "idle" : "valid"}
          message={checking ? "Checking…" : "Catalog found: 12 datasets."}
          inputMode="url"
        />
        <TextField label="Dataset id" value={id} onChange={setId} status="warning" message="An id like this already exists in Weather." required />
        <TextField label="Slug" value={slug} onChange={setSlug} status="invalid" message="Use lower-case letters, numbers and dashes." suffix=".pmtiles" />
        <TextField label="Region" value="us-west-2" onChange={() => {}} disabled prefix={<Globe size={16} aria-hidden="true" />} />
      </Stack>
    );
  },
};
