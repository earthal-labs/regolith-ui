import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import {
  Map,
  PortolanProvider,
  TimeSlider,
  CatalogExplorerApp,
  CatalogPortalApp,
  CatalogLayers,
  CatalogTimeSlider,
  HoverInfo,
  PeriodTimeSlider,
  Shell,
} from "../../src";
import { CATALOG_URL, TS_CATALOG_URL } from "../catalog";
import { needsCatalog } from "../support/needsCatalog";

const meta = { title: "Map/Time", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const Provider = ({ children, visible = [] }: { children: ReactNode; visible?: string[] }) => (
  <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={visible}>
    {children}
  </PortolanProvider>
);

/** Steps through times. Here the steps are passed in (hourly); with `collectionId` they come from the collection's items. */
export const TimeSliderStory: Story = {
  name: "TimeSlider",
  render: () => {
    const start = Date.UTC(2026, 6, 1);
    const times = Array.from({ length: 24 }, (_, h) => new Date(start + h * 3600_000).toISOString());
    return (
      <Provider>
        <div style={{ maxWidth: 420 }}>
          <TimeSlider times={times} label="Forecast hour" />
        </div>
      </Provider>
    );
  },
};

/**
 * The stock viewer on a dated catalog: a time slider appears for time series, steps prefetch and cross-fade,
 * and a joined per-time table colours the counties. Hover a county for its value; click it for its values over time.
 */
export const ExplorerWithTime: Story = {
  // The county table draws from zoom 5.2 (its `regolith:zoom`), so open on Texas through the link format the viewer reads.
  loaders: [
    async () => {
      history.replaceState(null, "", `${location.pathname}${location.search}#map=5.60/31.00000/-98.00000&layers=forecast`);
      return {};
    },
  ],
  render: () => needsCatalog(() => <CatalogExplorerApp catalogUrl={TS_CATALOG_URL!} initialVisible={["forecast"]} refresh={{ interval: 600_000 }} />),
};

/** A pared-down viewer from props: layers on at load, no Data panel (switch layers in Layers), no Export or Share. */
export const SimpleViewer: Story = {
  render: () =>
    needsCatalog(() => (
      <CatalogExplorerApp
        catalogUrl={TS_CATALOG_URL!}
        initialVisible={["grid-temp", "forecast"]}
        tools={["layers", "legend", "downloads", "bookmarks", "measure"]}
        layerChoices={["grid-temp", "forecast", "loop"]}
        headerActions={{ export: false, share: false }}
        syncUrl={false}
      />
    )),
};

/** No props beyond the URL: the catalog's `"regolith:viewer"` field picks the opening layers, tools, header buttons and start view. */
export const CatalogChosenViewer: Story = {
  render: () => needsCatalog(() => <CatalogExplorerApp catalogUrl={TS_CATALOG_URL!} syncUrl={false} />),
};

export const DaysThenHours: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!} initialVisible={["loop"]}>
        <Shell bottom={<PeriodTimeSlider collectionId="loop" />}>
          <Map label="Hourly loop" bounds={[-125, 24, 8, 55]}>
            <CatalogLayers />
            <HoverInfo />
          </Map>
        </Shell>
      </PortolanProvider>
    )),
};

/** `PeriodTimeSlider` with times passed in: no catalog items needed. */
export const PeriodSliderStandalone: Story = {
  render: () => {
    const times = [0, 1, 2].flatMap((d) => [0, 6, 12, 18].map((h) => new Date(Date.UTC(2026, 11, 8 + d, h)).toISOString()));
    return (
      <PortolanProvider catalogUrl={CATALOG_URL}>
        <div style={{ padding: "1rem", maxWidth: "36rem" }}>
          <PeriodTimeSlider times={times} summary />
        </div>
      </PortolanProvider>
    );
  },
};

/** `CatalogTimeSlider`: renders nothing until a visible collection is a time series. */
export const CatalogTimeSliderStory: Story = {
  name: "Catalog time slider",
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!} initialVisible={["loop"]}>
        <Shell bottom={<CatalogTimeSlider />}>
          <Map label="Loop">
            <CatalogLayers />
          </Map>
        </Shell>
      </PortolanProvider>
    )),
};

/** The portal on a dated catalog: thumbnails drawn from the data in each layer's own colours (wind as speed from u and v). */
export const PortalOnDatedCatalog: Story = {
  name: "Portal on a dated catalog",
  render: () => needsCatalog(() => <CatalogPortalApp catalogUrl={TS_CATALOG_URL!} links={[{ label: "Map", href: "#" }]} syncUrl={false} />),
};
