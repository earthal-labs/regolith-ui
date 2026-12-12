import { Download, Layers, Plus } from "lucide-react";
import { useState } from "react";
import {
  AvatarGroup,
  Button,
  Card,
  Checkbox,
  Chip,
  Group,
  Notice,
  PageHeader,
  Panel,
  ProgressBar,
  SegmentedControl,
  Select,
  Slider,
  Stack,
  Switch,
  Tabs,
  TextField,
} from "../../src";

const BASEMAPS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "imagery", label: "Imagery" },
];

/** One screen's worth of the library's own components, used as is, so a theme's whole effect shows at a glance. */
export function Showcase({ title = "Heat watch" }: { title?: string }) {
  const [basemap, setBasemap] = useState("light");
  const [opacity, setOpacity] = useState(80);
  const [labels, setLabels] = useState(true);
  const [units, setUnits] = useState<"f" | "c">("f");
  const [query, setQuery] = useState("");
  const [alerts, setAlerts] = useState(true);
  return (
    <Stack gap="lg">
      <PageHeader
        title={title}
        level={2}
        actions={
          <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />}>
            Add data
          </Button>
        }
      />
      <Notice kind="warning" title="Heat advisory" announce={false}>
        Afternoon highs above 100 °F across three counties.
      </Notice>
      <Panel heading="Layer settings" headingLevel={3} description="Surface temperature, hourly" actions={<Chip kind="success">Live</Chip>}>
        <Stack gap="md">
          <TextField label="Find a place" value={query} onChange={setQuery} placeholder="City, county or address" />
          <Select label="Basemap" value={basemap} onChange={setBasemap} options={BASEMAPS} />
          <Slider label="Opacity" value={opacity} onChange={setOpacity} format={(v) => `${v}%`} />
          <SegmentedControl
            label="Units"
            value={units}
            onChange={setUnits}
            options={[
              { value: "f", label: "°F" },
              { value: "c", label: "°C" },
            ]}
          />
          <Switch label="Place labels" checked={labels} onChange={setLabels} />
          <Checkbox label="Email me heat alerts" checked={alerts} onChange={setAlerts} />
        </Stack>
      </Panel>
      <Tabs
        label="Dataset"
        tabs={[
          { id: "overview", label: "Overview", content: <p style={{ margin: 0 }}>Hourly 2 m air temperature on a 3 km grid, updated every morning.</p> },
          { id: "files", label: "Files", content: <ProgressBar label="Preparing download" value={0.62} text="62%" /> },
          { id: "usage", label: "Usage", content: <p style={{ margin: 0 }}>Opened 1,204 times this week.</p> },
        ]}
      />
      <Card title="Surface temperature" eyebrow="Map layer" footer="Updated 2 hours ago" headingLevel={3}>
        <Group gap="sm">
          <Chip>temperature</Chip>
          <Chip kind="brand">forecast</Chip>
          <Chip kind="info">3 km</Chip>
        </Group>
      </Card>
      <Group gap="sm">
        <Button variant="primary" icon={<Layers size={16} aria-hidden="true" />}>
          Open in map
        </Button>
        <Button icon={<Download size={16} aria-hidden="true" />}>Download</Button>
        <Button variant="danger">Delete</Button>
      </Group>
      <AvatarGroup people={["Ada Okafor", "Ben Ortiz", "Cora Lin", "Dee Singh", "Eli Park"].map((name) => ({ name }))} max={4} />
    </Stack>
  );
}
