import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { Globe, Link2, Search } from "lucide-react";
import { useState } from "react";
import { Field, InputMessage, Stack, TextField } from "../../../src";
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

/** `sm` (2rem) for tool panels, `md` (2.25rem) for forms, `lg` (2.5rem) for page toolbars. `Select`, `NumberField`, `ColorInput` and `SearchBox` share the sizes. */
export const Sizes: Story = {
  render: function Render() {
    const [v, setV] = useState("Parcels");
    return (
      <Stack gap="md" style={{ maxInlineSize: 320 }}>
        <TextField label="Small" size="sm" value={v} onChange={setV} />
        <TextField label="Medium" value={v} onChange={setV} />
        <TextField label="Large" size="lg" value={v} onChange={setV} prefix={<Search size={16} aria-hidden="true" />} />
      </Stack>
    );
  },
};

/** `multiline` for a description or a code snippet; `rows` sets its starting height. */
export const Multiline: Story = {
  render: function Render() {
    const [v, setV] = useState("Hourly 2 m air temperature for the lower 48 states, at 3 km.");
    return (
      <div style={{ maxInlineSize: 420 }}>
        <TextField label="Description" multiline rows={4} value={v} onChange={setV} maxLength={300} />
      </div>
    );
  },
};

/**
 * `Field`: the label, hint, message and box every field shares, around a control of your own. Spread the props it
 * passes onto the control so the label, hint and error reach screen readers.
 */
export const CustomControl: Story = {
  render: function Render() {
    const [v, setV] = useState("2026-12-12");
    return (
      <div style={{ maxInlineSize: 280 }}>
        <Field label="Start date" hint="Data before this date is hidden.">
          {/* base-components: this story shows how to wrap a control the library doesn't have in Field. */}
          {(control) => <input {...control} type="date" value={v} onChange={(e) => setV(e.target.value)} />}
        </Field>
      </div>
    );
  },
};

/** `InputMessage` is the line under a field on its own, for a message that belongs to a whole form or a custom control. */
export const Messages: Story = {
  render: () => (
    <Stack gap="xs">
      <InputMessage>Changes apply to new uploads only.</InputMessage>
      <InputMessage status="valid">The address is reachable.</InputMessage>
      <InputMessage status="warning">This file is larger than most browsers draw smoothly.</InputMessage>
      <InputMessage status="invalid">Enter a whole email address.</InputMessage>
    </Stack>
  ),
};
