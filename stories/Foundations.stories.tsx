import type { Meta, StoryObj } from "@storybook/react-vite";
import { Download, Layers, Plus, Settings, Share2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Accordion,
  AccordionItem,
  ActionButton,
  Avatar,
  Button,
  Card,
  Chip,
  Combobox,
  Dropdown,
  FileDrop,
  Pagination,
  SearchBox,
  SegmentedControl,
  Stepper,
  Switch,
  Tabs,
  TextField,
  Tooltip,
} from "../src";
import portal from "./assets/gallery/portal.jpg";
import wind from "./assets/gallery/wind.jpg";
import dashboard from "./assets/gallery/dashboard.jpg";

const meta = { title: "Foundations", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const page = { display: "grid", gap: 32, maxWidth: 1040, fontFamily: "var(--rgl-font)", color: "var(--rgl-text)" } as const;
const row = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 } as const;

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section style={{ display: "grid", gap: 12, minWidth: 0 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{title}</h2>
        {note ? <p style={{ margin: "0.25rem 0 0", color: "var(--rgl-muted)", fontSize: "var(--rgl-font-md)" }}>{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Every colour token, read live from the stylesheet. Override any of them on `.rgl-root` (or `:root`) to theme an app. */
export const Colours: Story = {
  render: function Render() {
    const groups: [string, string[]][] = [
      ["Text and surfaces", ["--rgl-text", "--rgl-muted", "--rgl-bg", "--rgl-surface", "--rgl-border", "--rgl-control-off"]],
      ["Accent", ["--rgl-accent", "--rgl-accent-hover", "--rgl-accent-soft", "--rgl-accent-text", "--rgl-focus"]],
      [
        "Status",
        ["--rgl-success", "--rgl-success-soft", "--rgl-warning", "--rgl-warning-soft", "--rgl-error", "--rgl-error-soft", "--rgl-danger", "--rgl-info-soft"],
      ],
      ["Overlays", ["--rgl-tooltip-bg", "--rgl-backdrop"]],
    ];
    const ref = useRef<HTMLDivElement>(null);
    const [values, setValues] = useState<Record<string, string>>({});
    useEffect(() => {
      if (!ref.current) return;
      const css = getComputedStyle(ref.current);
      setValues(Object.fromEntries(groups.flatMap(([, names]) => names).map((n) => [n, css.getPropertyValue(n).trim()])));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
      <div ref={ref} className="rgl-root" style={page}>
        {groups.map(([title, names]) => (
          <Section key={title} title={title}>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(10rem, 1fr))", gap: 12 }}>
              {names.map((n) => (
                <li key={n} style={{ border: "1px solid var(--rgl-border)", borderRadius: "var(--rgl-radius)", overflow: "hidden" }}>
                  <div style={{ height: 56, background: `var(${n})`, borderBottom: "1px solid var(--rgl-border)" }} />
                  <div style={{ padding: "0.5rem 0.6rem", fontSize: "var(--rgl-font-sm)" }}>
                    <code>{n.replace("--rgl-", "")}</code>
                    <div style={{ color: "var(--rgl-muted)", minHeight: "1.4em" }}>{values[n] ?? ""}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
    );
  },
};

/** The type scale. Components inherit the app's font through `--rgl-font`. */
export const Type: Story = {
  render: () => (
    <div className="rgl-root" style={page}>
      <Section title="Sizes" note="Set --rgl-font to use your own typeface.">
        <div style={{ display: "grid", gap: 10 }}>
          {[
            ["lg", "Section titles and panel headings"],
            ["md", "Body text, inputs and buttons"],
            ["sm", "Secondary text, captions and card summaries"],
            ["xs", "Labels, footers and small print"],
          ].map(([size, use]) => (
            <div key={size} style={{ display: "grid", gridTemplateColumns: "5rem 1fr", alignItems: "baseline", gap: 12 }}>
              <code style={{ color: "var(--rgl-muted)", fontSize: "var(--rgl-font-xs)" }}>font-{size}</code>
              <span style={{ fontSize: `var(--rgl-font-${size})` }}>{use}</span>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Text colours">
        <p style={{ margin: 0 }}>
          Main text for what people read. <span style={{ color: "var(--rgl-muted)" }}>Muted text for what supports it.</span>{" "}
          <a href="#type" style={{ color: "var(--rgl-accent)" }}>
            Links and actions in the accent.
          </a>
        </p>
      </Section>
    </div>
  ),
};

/** `Button` in its four variants, with icons, icon-only, disabled and toggled; `ActionButton` shows its own progress. */
export const Buttons: Story = {
  render: function Render() {
    const [on, setOn] = useState(true);
    return (
      <div className="rgl-root" style={page}>
        <Section title="Variants" note="One primary action per view; secondary for the rest; quiet for low-key actions; danger to delete.">
          <div style={row}>
            <Button variant="primary">Save map</Button>
            <Button>Cancel</Button>
            <Button variant="quiet">Learn more</Button>
            <Button variant="danger">Delete</Button>
          </div>
        </Section>
        <Section title="With icons">
          <div style={row}>
            <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />}>
              Add data
            </Button>
            <Button icon={<Download size={16} aria-hidden="true" />}>Download</Button>
            <Button variant="quiet" icon={<Share2 size={16} aria-hidden="true" />}>
              Share
            </Button>
            <Button variant="danger" icon={<Trash2 size={16} aria-hidden="true" />}>
              Delete layer
            </Button>
          </div>
        </Section>
        <Section title="Icon only" note="Always with an accessible name, shown as a tooltip.">
          <div style={row}>
            <Tooltip text="Layers">
              <Button icon={<Layers size={16} aria-hidden="true" />} aria-label="Layers" />
            </Tooltip>
            <Tooltip text="Settings">
              <Button icon={<Settings size={16} aria-hidden="true" />} aria-label="Settings" />
            </Tooltip>
            <Tooltip text="Delete">
              <Button variant="danger" icon={<Trash2 size={16} aria-hidden="true" />} aria-label="Delete" />
            </Tooltip>
          </div>
        </Section>
        <Section title="States">
          <div style={row}>
            <Button aria-pressed={on} onClick={() => setOn((v) => !v)}>
              Labels {on ? "on" : "off"}
            </Button>
            <Button disabled>Disabled</Button>
            <Button variant="primary" disabled>
              Disabled primary
            </Button>
          </div>
        </Section>
        <Section title="Actions that take a moment" note="ActionButton shows busy, then done or failed, when its onClick returns a promise.">
          <div style={row}>
            <ActionButton kind="primary" onClick={() => new Promise((r) => setTimeout(r, 1200))} successLabel="Published">
              Publish
            </ActionButton>
            <ActionButton status="busy" busyLabel="Uploading…">
              Upload
            </ActionButton>
            <ActionButton status="error" errorLabel="Couldn't save">
              Save
            </ActionButton>
          </div>
        </Section>
      </div>
    );
  },
};

/** `Card`: the frame the catalog's dataset cards use, for anything. The whole card is one link or button. */
export const Cards: Story = {
  render: () => (
    <div className="rgl-root" style={page}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(15rem, 1fr))", gap: 16 }}>
        <Card
          title="City open data"
          href="#cards"
          image={portal}
          eyebrow="Site"
          footer={
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Avatar name="Ada Okafor" size="sm" decorative /> Ada Okafor · Updated today
            </span>
          }
        >
          Maps and data for residents, with a page for every dataset.
        </Card>
        <Card title="Wind this week" href="#cards" image={wind} eyebrow="Web map" footer="Published this week">
          Hourly wind over temperature, ready to share.
        </Card>
        <Card title="Parks dashboard" onClick={() => {}} image={dashboard} eyebrow="Dashboard" footer="Published in 2026">
          Headline figures and charts that follow the map.
        </Card>
        <Card title="A card without a picture" eyebrow="Note">
          Cards don&rsquo;t need a link or an image. This one only holds text.
        </Card>
      </div>
    </div>
  ),
};

/** Inputs: text fields with hints and validation, search, switches, choices, a type-ahead and a file drop. */
export const FormControls: Story = {
  name: "Form controls",
  render: function Render() {
    const [title, setTitle] = useState("Summer heat index");
    const [email, setEmail] = useState("ana@");
    const [q, setQ] = useState("");
    const [labels, setLabels] = useState(true);
    const [units, setUnits] = useState<"metric" | "imperial">("imperial");
    const [place, setPlace] = useState("");
    const [files, setFiles] = useState<File[]>([]);
    const places = ["Annapolis", "Baltimore", "Boston", "Denver", "Washington"].filter((p) => p.toLowerCase().includes(place.toLowerCase()));
    return (
      <div className="rgl-root" style={{ ...page, maxWidth: 480 }}>
        <TextField label="Title" hint="Shown on the dataset's card and page." value={title} onChange={setTitle} required />
        <TextField label="Contact email" type="email" value={email} onChange={setEmail} status="invalid" message="Enter a whole email address." />
        <SearchBox label="Search datasets" value={q} onChange={setQ} placeholder="Search datasets, places, variables" />
        <Switch checked={labels} onChange={setLabels} label="Show labels" />
        <SegmentedControl
          label="Units"
          value={units}
          onChange={setUnits}
          options={[
            { value: "metric", label: "Metric" },
            { value: "imperial", label: "Imperial" },
          ]}
        />
        <Combobox
          label="Go to a place"
          placeholder="Type a city"
          query={place}
          onQueryChange={setPlace}
          options={place ? places.map((p) => ({ key: p, title: p, detail: "City" })) : []}
          onChoose={(i) => setPlace(places[i] ?? place)}
        />
        <FileDrop files={files} onChange={setFiles} accept=".geojson,.csv,.parquet" multiple hint="GeoJSON, CSV or GeoParquet" />
      </div>
    );
  },
};

/** Moving around: tabs, steps, pages, menus and sections that open. */
export const Navigation: Story = {
  render: function Render() {
    const [step, setStep] = useState(1);
    const [pageNo, setPageNo] = useState(2);
    return (
      <div className="rgl-root" style={{ ...page, maxWidth: 640 }}>
        <Section title="Tabs">
          <Tabs
            label="Dataset"
            tabs={[
              { id: "overview", label: "Overview", content: <p>What the data is and where it comes from.</p> },
              { id: "fields", label: "Fields", content: <p>Every column, with its type and description.</p> },
              { id: "files", label: "Files", content: <p>Downloads in each format.</p> },
            ]}
          />
        </Section>
        <Section title="Steps">
          <Stepper
            steps={[
              { id: "source", label: "Source" },
              { id: "check", label: "Check" },
              { id: "details", label: "Details" },
              { id: "publish", label: "Publish" },
            ]}
            current={step}
            onStepClick={setStep}
          />
          <div style={row}>
            <Button disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
            <Button variant="primary" disabled={step === 3} onClick={() => setStep((s) => s + 1)}>
              Next
            </Button>
          </div>
        </Section>
        <Section title="Pages">
          <Pagination page={pageNo} pages={8} onPage={setPageNo} />
        </Section>
        <Section title="Menu and tags">
          <div style={row}>
            <Dropdown
              label="Layer actions"
              trigger={<Settings size={16} aria-hidden="true" />}
              align="start"
              items={[
                { label: "Zoom to layer", onSelect: () => {} },
                { label: "Rename", onSelect: () => {} },
                { label: "Remove", onSelect: () => {} },
              ]}
            />
            <Chip>temperature</Chip>
            <Chip kind="info">Time series</Chip>
            <Chip kind="success">Published</Chip>
            <Chip kind="warning">Draft</Chip>
          </div>
        </Section>
        <Section title="Sections that open">
          <Accordion>
            <AccordionItem heading="Licence">CC-BY-4.0: use it for anything, with credit.</AccordionItem>
            <AccordionItem heading="Coverage">The contiguous United States, hourly.</AccordionItem>
          </Accordion>
        </Section>
      </div>
    );
  },
};
