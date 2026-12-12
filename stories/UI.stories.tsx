import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronRight, Layers, Settings } from "lucide-react";
import { useState } from "react";
import { Accordion, AccordionItem, Banner, CopyField, Dialog, Dropdown, Flow, SegmentedControl, Switch, Tooltip } from "../src";

const meta = { title: "UI building blocks", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const box = { maxWidth: 360, display: "grid", gap: 16, fontFamily: "system-ui, sans-serif" } as const;

/** An on/off switch for settings that apply at once. */
export const SwitchStory: Story = {
  name: "Switch",
  render: function Render() {
    const [a, setA] = useState(true);
    const [b, setB] = useState(false);
    return (
      <div className="rgl-root" style={box}>
        <Switch checked={a} onChange={setA} label="Show labels" />
        <Switch checked={b} onChange={setB} label="Cluster points" />
        <Switch checked={false} onChange={() => {}} label="Unavailable" disabled />
      </div>
    );
  },
};

/** A menu button: arrow keys move, Escape closes, focus returns to the button. */
export const DropdownStory: Story = {
  name: "Dropdown",
  render: function Render() {
    const [last, setLast] = useState("nothing yet");
    return (
      <div className="rgl-root" style={box}>
        <Dropdown
          label="Layer actions"
          trigger={<Settings size={18} aria-hidden="true" />}
          align="start"
          items={[
            { label: "Zoom to layer", onSelect: () => setLast("Zoom to layer") },
            { label: "Show details", onSelect: () => setLast("Show details") },
            { label: "Remove", onSelect: () => setLast("Remove"), disabled: true },
          ]}
        />
        <p className="rgl-muted">Chose: {last}</p>
      </div>
    );
  },
};

/** Collapsible sections with a count or note beside each heading. */
export const AccordionStory: Story = {
  name: "Accordion",
  render: () => (
    <div className="rgl-root" style={box}>
      <Accordion>
        <AccordionItem heading="Boundaries" meta="3">
          <p className="rgl-muted">US counties, Netherlands provinces, Boston open space.</p>
        </AccordionItem>
        <AccordionItem heading="Imagery" meta="2" defaultOpen={false}>
          <p className="rgl-muted">A single COG and a set of scenes.</p>
        </AccordionItem>
      </Accordion>
    </div>
  ),
};

/** A list that drills into a detail view and back, inside one panel. */
export const FlowStory: Story = {
  name: "Flow",
  render: function Render() {
    const [open, setOpen] = useState<string | null>(null);
    return (
      <div className="rgl-root rgl-panel" style={box}>
        <Flow detail={open ? <p>Everything about {open}.</p> : null} detailTitle={open ?? undefined} onBack={() => setOpen(null)} backLabel="All layers">
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 2 }}>
            {["Counties", "Rivers", "Parks"].map((n) => (
              <li key={n}>
                <button
                  type="button"
                  className="rgl-button rgl-button--quiet"
                  style={{ inlineSize: "100%", justifyContent: "space-between" }}
                  onClick={() => setOpen(n)}
                >
                  <span>{n}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </Flow>
      </div>
    );
  },
};

/** A few mutually exclusive choices side by side. */
export const SegmentedControlStory: Story = {
  name: "SegmentedControl",
  render: function Render() {
    const [unit, setUnit] = useState<"metric" | "imperial">("metric");
    return (
      <div className="rgl-root" style={box}>
        <SegmentedControl
          label="Units"
          value={unit}
          onChange={setUnit}
          options={[
            { value: "metric", label: "Metric" },
            { value: "imperial", label: "Imperial" },
          ]}
        />
      </div>
    );
  },
};

/** A modal dialog on the native element. */
export const DialogStory: Story = {
  name: "Dialog",
  render: function Render() {
    const [open, setOpen] = useState(false);
    return (
      <div className="rgl-root" style={box}>
        <button type="button" className="rgl-button" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>
          About this map
        </button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          heading="About this map"
          size="sm"
          footer={
            <button type="button" className="rgl-button" onClick={() => setOpen(false)}>
              Close
            </button>
          }
        >
          <p>Data comes straight from a Portolan catalog: no server in between.</p>
        </Dialog>
      </div>
    );
  },
};

/** A short hint on hover and focus. */
export const TooltipStory: Story = {
  name: "Tooltip",
  render: () => (
    <div className="rgl-root" style={{ ...box, paddingTop: 40 }}>
      <Tooltip text="Layers">
        <button type="button" className="rgl-icon-button" aria-label="Layers">
          <Layers size={18} aria-hidden="true" />
        </button>
      </Tooltip>
    </div>
  ),
};

/** A read-only value with a Copy button. */
export const CopyFieldStory: Story = {
  name: "CopyField",
  render: () => (
    <div className="rgl-root" style={box}>
      <CopyField label="Catalog URL" value="https://example.com/catalog.json" />
    </div>
  ),
};

/** Banner: a full-width notice under a site bar, in three tones, with an optional link and close button. */
export const BannerStory: Story = {
  name: "Banner",
  parameters: { layout: "fullscreen" },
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
