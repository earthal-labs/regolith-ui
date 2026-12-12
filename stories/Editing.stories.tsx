import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ItemDetailsEditor, Markdown, MarkdownEditor, type ItemDetailsEdit } from "../src";

const meta = { title: "Editing", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const SAMPLE = `## About

Hourly **air temperature** over the lower 48 states, sharpened to a _3 km_ grid.

- Updated every 6 hours
- Seven days ahead

| Variable | Unit | Range |
| :--- | :---: | ---: |
| Temperature | °F | -40 to 120 |
| Dew point | °F | -40 to 90 |

> Experimental. See [the method](https://example.org/method).

Typed HTML stays text: <script>alert(1)</script>`;

/** `MarkdownEditor`: a tool bar for headings, emphasis, lists, links and tables, and a preview. */
export const DescriptionEditor: Story = {
  name: "Markdown editor",
  render: function Render() {
    const [v, setV] = useState(SAMPLE);
    return (
      <div style={{ maxWidth: 760 }}>
        <MarkdownEditor label="Description" value={v} onChange={setV} hint="Use the tool bar for headings, lists, links and tables." />
      </div>
    );
  },
};

/** `Markdown`: how catalog text reads on an item page. */
export const Rendered: Story = {
  name: "Markdown text",
  render: () => (
    <div style={{ maxWidth: 760, fontFamily: "system-ui, sans-serif" }}>
      <Markdown>{SAMPLE}</Markdown>
    </div>
  ),
};

/**
 * `ItemDetailsEditor`: the item page's Edit, for owners and administrators. It opens from the item page's dark band, as
 * it does in the app, so the band's own button styles can't leak into the dialog unnoticed (they hid Cancel once).
 */
export const ItemDetails: Story = {
  name: "Item details editor",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const [open, setOpen] = useState(true);
    const [value, setValue] = useState<ItemDetailsEdit>({
      title: "Temperature, 3 km",
      summary: "Hourly air temperature over the lower 48 states, sharpened to 3 km.",
      description: SAMPLE,
      terms: "Experimental. Not for safety-critical decisions.",
      acknowledgements: "Contains modified open forecast data (CC-BY-4.0).",
      keywords: ["temperature", "forecast", "heat"],
      license: "CC-BY-4.0",
    });
    return (
      <header className="rgl-item__header rgl-hero" style={{ padding: 24 }}>
        <button type="button" className="rgl-button" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>
          Edit
        </button>
        <ItemDetailsEditor open={open} onClose={() => setOpen(false)} kind="dataset" value={value} onSave={async (d) => setValue((v) => ({ ...v, ...d }))} />
      </header>
    );
  },
};
