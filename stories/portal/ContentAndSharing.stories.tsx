import type { Meta, StoryObj } from "@storybook/react-vite";
import { Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Button,
  CatalogPortalApp,
  createMemoryPortal,
  FeaturedEditor,
  FileDrop,
  ProgressBar,
  ShareDialog,
  Stepper,
  useDemoAuth,
  PortolanProvider,
  ItemDetailsEditor,
  type ItemDetailsEdit,
} from "../../src";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../sampleCatalog";
import { Frame, fullSeed, SITE_USER, usePortalDemo } from "../support/portalDemo";

const meta = { title: "Portal/Content and sharing", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Who an item is shared with. A Contributor can't share with everyone, so that option is off with the reason. Groups
 * the person can't see are never listed, and saving keeps any shares with them.
 */
export const Sharing: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    const [open, setOpen] = useState(true);
    return (
      <Frame portal={portal}>
        <div>
          <Button onClick={() => setOpen(true)} icon={<Share2 size={16} aria-hidden="true" />}>
            Share Parcels
          </Button>
        </div>
        <ShareDialog open={open} onClose={() => setOpen(false)} itemId="parcels" itemTitle="Parcels" />
      </Frame>
    );
  },
};

/** Stepper and FileDrop, the pieces of a multistep upload like Regolith's Add Data. */
export const MultistepUpload: Story = {
  name: "Stepper and FileDrop",
  render: function Render() {
    const [step, setStep] = useState(0);
    const [files, setFiles] = useState<File[]>([new File([new Uint8Array(4_200_000)], "parcels.zip"), new File([new Uint8Array(820_000)], "zoning.parquet")]);
    const steps = [
      { id: "source", label: "Source" },
      { id: "check", label: "Check" },
      { id: "details", label: "Details" },
      { id: "add", label: "Add" },
    ];
    return (
      <div style={{ display: "grid", gap: 24, maxWidth: 760, fontFamily: "system-ui, sans-serif" }}>
        <Stepper steps={steps} current={step} onStepClick={setStep} />
        <FileDrop
          files={files}
          onChange={setFiles}
          accept=".zip,.parquet,.geojson,.gpkg,.tif,.tiff,.csv"
          maxSize={5 * 1024 ** 3}
          hint="GeoParquet, GeoJSON, GeoPackage, zipped shapefiles, GeoTIFF or CSV. Up to 5 GB a file."
          renderFileStatus={(f) => (f.name === "parcels.zip" ? <ProgressBar label={`Uploading ${f.name}`} value={0.62} size="sm" hideLabel /> : null)}
        />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Button disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            Back
          </Button>
          <Button variant="primary" disabled={step === steps.length - 1} onClick={() => setStep((s) => s + 1)}>
            Next
          </Button>
        </div>
      </div>
    );
  },
};

/** A dataset's page for its owner: History with Restore, and the More menu with Upload new version and Delete. */
export const DatasetLifecycle: Story = {
  name: "Dataset history and More menu",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal(fullSeed()), []);
    const auth = useDemoAuth(SITE_USER, true);
    return (
      <CatalogPortalApp
        catalogUrl={SAMPLE_CATALOG_URL}
        fetch={sampleFetch}
        auth={auth}
        portal={portal}
        home
        syncUrl={false}
        initialItem="weather/hrrr-temperature"
        addHref="#add"
        updateHref={(id) => `#add?update=${encodeURIComponent(id)}`}
      />
    );
  },
};

/** The administrator's home page editor: feature public datasets and groups, in order. */
export const Featured: Story = {
  name: "Featured content editor",
  render: function Render() {
    const portal = usePortalDemo();
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <Frame portal={portal}>
          <FeaturedEditor />
        </Frame>
      </PortolanProvider>
    );
  },
};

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
        <Button style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>
          Edit
        </Button>
        <ItemDetailsEditor open={open} onClose={() => setOpen(false)} kind="dataset" value={value} onSave={async (d) => setValue((v) => ({ ...v, ...d }))} />
      </header>
    );
  },
};
