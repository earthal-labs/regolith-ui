import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { FormActions, FormSections, Select, Stack, TextField } from "../../../src";

const meta = {
  title: "Components/Inputs/FormSections",
  component: FormSections,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof FormSections>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A settings form in three sections. Each closed section says what it holds now, so a person opens only the one they
 * want to change; one that needs fixing says so while closed. `FormActions` ends the form.
 */
export const Settings: Story = {
  args: { sections: [] },
  render: function Render() {
    const [name, setName] = useState("County boundaries");
    const [licence, setLicence] = useState("CC-BY-4.0");
    const [contact, setContact] = useState("gis@");
    const contactOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact);
    return (
      <Stack style={{ maxInlineSize: 520 }}>
        <FormSections
          defaultOpen="name"
          sections={[
            { id: "name", title: "Name", preview: name || null, children: <TextField label="Title" value={name} onChange={setName} /> },
            {
              id: "licence",
              title: "Licence",
              preview: licence,
              children: (
                <Select
                  label="Licence"
                  value={licence}
                  onChange={setLicence}
                  options={[
                    { value: "CC-BY-4.0", label: "CC-BY-4.0" },
                    { value: "CC0-1.0", label: "CC0-1.0" },
                    { value: "proprietary", label: "Proprietary" },
                  ]}
                />
              ),
            },
            {
              id: "contact",
              title: "Contact",
              preview: contact || null,
              invalid: !contactOk,
              children: (
                <TextField
                  label="Email"
                  type="email"
                  value={contact}
                  onChange={setContact}
                  status={contactOk ? "idle" : "invalid"}
                  message={contactOk ? undefined : "Enter a whole email address."}
                />
              ),
            },
          ]}
        />
        <FormActions onSave={() => new Promise((r) => setTimeout(r, 800))} onCancel={() => {}} disabled={!contactOk} />
      </Stack>
    );
  },
};
