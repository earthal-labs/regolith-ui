import type { Meta, StoryObj } from "@storybook/react-vite";
import { Globe, Inbox, Link2, Save, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import {
  ActionButton,
  Avatar,
  AvatarGroup,
  Chip,
  ConfirmDialog,
  EmptyState,
  Notice,
  ProgressBar,
  Skeleton,
  Spinner,
  TextField,
  ToastProvider,
  useToast,
} from "../src";

const meta = { title: "Feedback and states", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const box = { maxWidth: 420, display: "grid", gap: 20, fontFamily: "system-ui, sans-serif" } as const;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Determinate, indeterminate, finished and failed. The hairline size sits inside cards and headers. */
export const Progress: Story = {
  name: "ProgressBar",
  render: function Render() {
    const [v, setV] = useState(0.18);
    useEffect(() => {
      const t = setInterval(() => setV((x) => (x >= 1 ? 0.05 : Math.min(1, x + 0.07))), 600);
      return () => clearInterval(t);
    }, []);
    return (
      <div style={box}>
        <ProgressBar label="Uploading counties.parquet" value={v} text={`${Math.round(v * 48)} of 48 MB`} />
        <ProgressBar label="Building map tiles" />
        <ProgressBar label="Ingest finished" value={1} status="success" text="12 files" />
        <ProgressBar label="Export failed at" value={0.62} status="error" />
        <ProgressBar label="Loading layer" hideLabel size="sm" />
      </div>
    );
  },
};

/** Three sizes; a label makes it a status for screen readers. */
export const Spinners: Story = {
  name: "Spinner",
  render: () => (
    <div style={{ ...box, gridTemplateColumns: "repeat(3, max-content)", alignItems: "center", gap: 28 }}>
      <Spinner size="sm" label="Loading" />
      <Spinner />
      <Spinner size="lg" />
    </div>
  ),
};

/** Initials with a steady colour per name, or a picture; squares for organisations. Groups overlap with a "+N". */
export const Avatars: Story = {
  name: "Avatar",
  render: () => (
    <div style={box}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <Avatar name="Ana Ruiz" size="xs" />
        <Avatar name="Ana Ruiz" size="sm" />
        <Avatar name="Ana Ruiz" />
        <Avatar name="Ana Ruiz" size="lg" />
        <Avatar name="Ana Ruiz" size="xl" />
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <Avatar name="NOAA" shape="square" size="lg" />
        <Avatar name="USGS" shape="square" size="lg" />
        <Avatar name="Earthal Labs" shape="square" size="lg" />
        <Avatar name="US Census Bureau" shape="square" size="lg" />
        <Avatar name="ECMWF" shape="square" size="lg" />
      </div>
      <AvatarGroup people={["Ana Ruiz", "Ben Okafor", "Chen Li", "Dana Shah", "Eli Park", "Femi Ade"].map((name) => ({ name }))} size="md" />
    </div>
  ),
};

function ToastButtons() {
  const toast = useToast();
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <button type="button" className="rgl-button" onClick={() => toast.success("Layer published", "Air temperature is live on the map.")}>
        Success
      </button>
      <button type="button" className="rgl-button" onClick={() => toast.info("New data", "The 12:00 forecast has loaded.")}>
        Info
      </button>
      <button type="button" className="rgl-button" onClick={() => toast.warning("Large download", "This file is 2.4 GB.")}>
        Warning
      </button>
      <button type="button" className="rgl-button" onClick={() => toast.error("Couldn't save", "The catalog didn't answer. Try again.")}>
        Error
      </button>
      <button
        type="button"
        className="rgl-button"
        onClick={() => toast.show({ kind: "info", title: "Layer removed", action: { label: "Undo", onClick: () => toast.success("Layer restored") } })}
      >
        With an action
      </button>
    </div>
  );
}

function ShowOnMount() {
  const toast = useToast();
  useEffect(() => {
    toast.success("Layer published", "Air temperature is live on the map.");
    toast.show({ kind: "warning", title: "Forecast is 3 hours old", action: { label: "Refresh", onClick: () => {} }, duration: 0 });
  }, [toast]);
  return null;
}

/** Calcite-style alerts: they slide in at the bottom, close themselves (errors stay), pause on hover and focus. */
export const Toasts: Story = {
  name: "Toast",
  render: () => (
    <ToastProvider>
      <div style={box}>
        <ToastButtons />
        <ShowOnMount />
      </div>
    </ToastProvider>
  ),
};

/** Ask before acting. A promise keeps it busy; a rejection shows why and stays open. */
export const Confirm: Story = {
  name: "ConfirmDialog",
  render: function Render() {
    const [open, setOpen] = useState(true);
    const [fail, setFail] = useState(false);
    return (
      <div style={{ ...box, justifyItems: "start" }}>
        <label style={{ display: "flex", gap: 8 }}>
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Make the delete fail
        </label>
        <button type="button" className="rgl-button rgl-button--danger" onClick={() => setOpen(true)}>
          <Trash2 size={16} aria-hidden="true" /> Delete dataset
        </button>
        <ConfirmDialog
          open={open}
          onClose={() => setOpen(false)}
          kind="danger"
          heading="Delete this dataset?"
          confirmLabel="Delete dataset"
          onConfirm={async () => {
            await wait(1200);
            if (fail) throw new Error("The bucket refused the delete (403).");
          }}
        >
          <p>Air temperature and its 1,204 files go for good. Maps using it will show a gap.</p>
        </ConfirmDialog>
      </div>
    );
  },
};

/** Every state a field can be in: hint, required, checking, valid, warning, invalid, disabled. */
export const Fields: Story = {
  name: "TextField",
  render: function Render() {
    const [url, setUrl] = useState("https://data.example.com/catalog.json");
    const [name, setName] = useState("air-temperature");
    const [email, setEmail] = useState("ana@");
    const [slug, setSlug] = useState("Air Temperature!");
    const checking = url.length > 0 && !url.endsWith(".json");
    return (
      <div style={box}>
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
        <TextField label="Dataset id" value={name} onChange={setName} status="warning" message="An id like this already exists in Weather." required />
        <TextField
          label="Notify"
          type="email"
          value={email}
          onChange={setEmail}
          status="invalid"
          message="Enter a whole email address, like name@example.com."
        />
        <TextField label="Slug" value={slug} onChange={setSlug} status="invalid" message="Use lower-case letters, numbers and dashes." suffix=".pmtiles" />
        <TextField label="Region" value="us-west-2" onChange={() => {}} disabled prefix={<Globe size={16} aria-hidden="true" />} />
      </div>
    );
  },
};

/** Buttons that show busy, then whether it worked, by themselves when `onClick` returns a promise. */
export const ActionButtons: Story = {
  name: "ActionButton",
  render: () => (
    <div style={{ ...box, gridTemplateColumns: "repeat(2, max-content)" }}>
      <ActionButton kind="primary" icon={<Save size={16} aria-hidden="true" />} onClick={() => wait(1500)} successLabel="Saved">
        Save
      </ActionButton>
      <ActionButton
        icon={<Upload size={16} aria-hidden="true" />}
        busyLabel="Publishing…"
        onClick={() => wait(1500).then(() => Promise.reject(new Error("no")))}
        errorLabel="Couldn't publish"
      >
        Publish
      </ActionButton>
      <ActionButton status="busy">Exporting</ActionButton>
      <ActionButton status="success" successLabel="Exported">
        Export
      </ActionButton>
      <ActionButton status="error" errorLabel="Export failed">
        Export
      </ActionButton>
      <ActionButton kind="danger" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => wait(1000)} successLabel="Removed">
        Remove
      </ActionButton>
    </div>
  ),
};

/** Tags, toggles, removable filters and status chips. */
export const Chips: Story = {
  name: "Chip",
  render: function Render() {
    const [on, setOn] = useState(["forecast"]);
    const [filters, setFilters] = useState(["NOAA", "Raster", "temperature"]);
    const toggle = (t: string) => setOn((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]));
    return (
      <div style={box}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <Chip>temperature</Chip>
          <Chip size="sm">hourly</Chip>
          <Chip icon={<Avatar name="NOAA" size="xs" shape="square" decorative />}>NOAA</Chip>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {["forecast", "observed", "satellite"].map((t) => (
            <Chip key={t} onClick={() => toggle(t)} selected={on.includes(t)}>
              {t}
            </Chip>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {filters.map((f) => (
            <Chip key={f} kind="brand" onRemove={() => setFilters((s) => s.filter((x) => x !== f))}>
              {f}
            </Chip>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <Chip kind="success">Live</Chip>
          <Chip kind="warning">Stale</Chip>
          <Chip kind="error">Failed</Chip>
          <Chip kind="info">Draft</Chip>
        </div>
      </div>
    );
  },
};

/** Placeholders while content loads, and what shows when there's nothing. */
export const LoadingAndEmpty: Story = {
  name: "Skeleton and EmptyState",
  render: () => (
    <div style={{ ...box, maxWidth: 560 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <Skeleton shape="circle" />
        <div style={{ flex: 1 }}>
          <Skeleton lines={2} />
        </div>
      </div>
      <Skeleton shape="rect" height={120} />
      <EmptyState
        icon={<Inbox size={36} />}
        heading="No uploads yet"
        action={
          <button type="button" className="rgl-button rgl-button--primary">
            <Upload size={16} aria-hidden="true" /> Upload data
          </button>
        }
      >
        <p>Drop GeoParquet, GeoTIFF or CSV files to add them to the catalog.</p>
      </EmptyState>
    </div>
  ),
};

/** All the states on one board: for the docs and the website. */
export const Board: Story = {
  name: "All states",
  parameters: { layout: "fullscreen" },
  render: () => (
    <ToastProvider placement="bottom-end">
      <ShowOnMount />
      <div style={{ background: "#f5f7fa", minHeight: "100vh", padding: 32, fontFamily: "system-ui", boxSizing: "border-box" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20, maxWidth: 1100 }}>
          <section className="rgl-panel" style={{ display: "grid", gap: 16, padding: 20, alignContent: "start" }} aria-label="Progress">
            <ProgressBar label="Uploading counties.parquet" value={0.64} text="31 of 48 MB" />
            <ProgressBar label="Building map tiles" />
            <ProgressBar label="Ingest finished" value={1} status="success" text="12 files" />
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <Spinner size="sm" />
              <Spinner />
              <Spinner size="lg" />
              <AvatarGroup people={["Ana Ruiz", "Ben Okafor", "Chen Li", "Dana Shah", "Eli Park"].map((name) => ({ name }))} size="md" max={4} />
            </div>
          </section>
          <section className="rgl-panel" style={{ display: "grid", gap: 14, padding: 20, alignContent: "start" }} aria-label="Fields">
            <TextField
              label="Catalog URL"
              value="https://data.example.com/catalog.json"
              onChange={() => {}}
              status="valid"
              message="Catalog found: 12 datasets."
            />
            <TextField label="Notify" value="ana@" onChange={() => {}} status="invalid" message="Enter a whole email address." />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <ActionButton status="busy">Publishing</ActionButton>
              <ActionButton status="success" successLabel="Saved">
                Save
              </ActionButton>
              <ActionButton status="error" errorLabel="Failed">
                Export
              </ActionButton>
            </div>
          </section>
          <section className="rgl-panel" style={{ display: "grid", gap: 12, padding: 20, alignContent: "start" }} aria-label="Notices and chips">
            <Notice kind="success" title="Catalog refreshed" announce={false}>
              3 datasets have new data.
            </Notice>
            <Notice kind="warning" title="Forecast is 3 hours old" announce={false} />
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Chip kind="success">Live</Chip>
              <Chip kind="warning">Stale</Chip>
              <Chip kind="error">Failed</Chip>
              <Chip kind="brand" onRemove={() => {}}>
                NOAA
              </Chip>
              <Chip onClick={() => {}} selected>
                forecast
              </Chip>
            </div>
          </section>
        </div>
      </div>
    </ToastProvider>
  ),
};
