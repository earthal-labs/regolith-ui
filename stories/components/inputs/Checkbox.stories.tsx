import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { useState } from "react";
import { Checkbox, CheckboxGroup, Stack } from "../../../src";
import { hidden } from "../../support/controls";

const meta = {
  title: "Components/Inputs/Checkbox",
  component: Checkbox,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { label: "Show hidden columns", checked: false, description: "", disabled: false, onChange: fn() },
  argTypes: { label: { control: "text" }, description: { control: "text" }, onChange: hidden },
  render: function Render(args) {
    const [, update] = useArgs();
    return <Checkbox {...args} onChange={(checked) => update({ checked })} />;
  },
} satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One yes-or-no choice that takes effect when the form is saved. For a setting that applies at once, use `Switch`. */
export const Playground: Story = {};

/** A description under the label explains a consequence. */
export const WithDescription: Story = { args: { label: "Also delete the catalog and its data", description: "Datasets, files and history go with the site." } };

/** `CheckboxGroup`: several choices from a list, in a fieldset with a legend. */
export const Group: Story = {
  render: function Render() {
    const [groups, setGroups] = useState<string[]>(["planning"]);
    return (
      <Stack style={{ minInlineSize: 260 }}>
        <CheckboxGroup
          label="Share with groups"
          value={groups}
          onChange={setGroups}
          options={[
            { value: "planning", label: "Planning" },
            { value: "field", label: "Field crews" },
            { value: "archive", label: "Archive (read only)", disabled: true },
          ]}
        />
      </Stack>
    );
  },
};
