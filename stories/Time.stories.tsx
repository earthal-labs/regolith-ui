import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactElement, ReactNode } from "react";
import {
  CatalogExplorerApp,
  CatalogPortalApp,
  CatalogLayers,
  CatalogTimeSlider,
  FeatureInfo,
  HoverInfo,
  Legend,
  Map,
  MapOverlay,
  Notice,
  PeriodTimeSlider,
  PlaceSearch,
  PortolanProvider,
  Shell,
  type Geocoder,
  LayerList,
  usePortolan,
  type Symbology,
} from "../src";
import { useEffect } from "react";
import { CATALOG_URL, TS_CATALOG_URL } from "./catalog";

const meta = { title: "Time and places", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const needsCatalog = (children: () => ReactNode): ReactElement =>
  TS_CATALOG_URL ? (
    <>{children()}</>
  ) : (
    <div style={{ padding: "1rem", maxWidth: "40rem" }}>
      <Notice kind="info" title="Needs a dated catalog">
        Set STORYBOOK_TS_CATALOG_URL to a Portolan catalog with time-stepped items and a `regolith:join` table to see this story.
      </Notice>
    </div>
  );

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

/**
 * A national raster loop: a collection marked `regolith:animate` with `regolith:zoom` {"max": 6} plays on its own when
 * zoomed out, blending smoothly between hours, and fades out as you zoom in to the county table (`regolith:zoom` {"min": 5.2}).
 */
export const NationalLoop: Story = {
  render: () => needsCatalog(() => <CatalogExplorerApp catalogUrl={TS_CATALOG_URL!} initialVisible={["forecast", "grid-temp"]} syncUrl={false} />),
};

/**
 * Wind as flowing streaks: a collection with `regolith:wind` and `style: "overlay"` (u and v in one COG per hour) draws
 * white particles carried by the wind, here over temperature. The streaks keep flowing while the time is paused.
 * `links` puts the portal's top bar on the map, so the two pages share one header.
 */
export const WindFlow: Story = {
  render: () =>
    needsCatalog(() => (
      <CatalogExplorerApp
        catalogUrl={TS_CATALOG_URL!}
        initialVisible={["grid-temp", "wind"]}
        syncUrl={false}
        links={[
          { label: "Datasets", href: "#" },
          { label: "Map", href: "#", current: true },
        ]}
      />
    )),
};

/** The same wind streaks over gusts, which are their own animated layer: switch either off in Layers. */
export const WindOverGusts: Story = {
  render: () => needsCatalog(() => <CatalogExplorerApp catalogUrl={TS_CATALOG_URL!} initialVisible={["gust", "wind"]} syncUrl={false} />),
};

/** The portal on a dated catalog: thumbnails drawn from the data in each layer's own colours (wind as speed from u and v). */
export const PortalOnDatedCatalog: Story = {
  name: "Portal on a dated catalog",
  render: () => needsCatalog(() => <CatalogPortalApp catalogUrl={TS_CATALOG_URL!} links={[{ label: "Map", href: "#" }]} syncUrl={false} />),
};

/** `PeriodTimeSlider`: days as a toggle group, then the hours of the chosen day, with an "All day" summary view. */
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

/** No props beyond the URL: the catalog's `"regolith:viewer"` field picks the opening layers, tools and header buttons. */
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

/** A geocoder that searches a fixed list: how to plug in any service. The default is Photon (OpenStreetMap). */
const demoGeocoder: Geocoder = {
  attribution: "Demo places",
  async search(query) {
    const places = [
      { id: "olympia", name: "Olympia", detail: "Washington, United States", kind: "city", point: [-122.9007, 47.0379] as [number, number] },
      {
        id: "wa",
        name: "Washington",
        detail: "United States",
        kind: "state",
        point: [-120.5, 47.4] as [number, number],
        bbox: [-124.8, 45.5, -116.9, 49] as [number, number, number, number],
      },
      { id: "amsterdam", name: "Amsterdam", detail: "North Holland, Netherlands", kind: "city", point: [4.9041, 52.3676] as [number, number] },
    ];
    return places.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  },
};

/** `PlaceSearch`: go to an address or place. Shown here with a demo geocoder; omit `geocoder` for Photon. */
export const PlaceSearchStory: Story = {
  name: "Place search",
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL}>
      <Shell
        start={
          <div style={{ padding: "0.75rem" }}>
            <PlaceSearch geocoder={demoGeocoder} />
          </div>
        }
      >
        <Map label="Map">
          <CatalogLayers />
          <FeatureInfo />
          <MapOverlay position="top-right">
            <Legend headingLevel={2} />
          </MapOverlay>
        </Map>
      </Shell>
    </PortolanProvider>
  ),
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

/** Applies a symbology once the catalog is in, as a person would in the Symbology panel. */
function StartWith({ styles }: { styles: Record<string, Symbology> }) {
  const { status, setSymbology } = usePortolan();
  useEffect(() => {
    if (status === "ready") for (const [id, s] of Object.entries(styles)) setSymbology(id, s);
  }, [status, styles, setSymbology]);
  return null;
}

const windByTemperature: Record<string, Symbology> = { wind: { type: "stretch", wind: { streaks: "layer", layer: "grid-temp" } } };

/**
 * Wind streaks coloured by temperature where each one is (Layers, ⋯, Symbology, Streak colour: Another layer), with the
 * temperature layer itself off. Its own symbology sets the streak colours, so restyling it recolours the streaks too.
 */
export const WindColouredByTemperature: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!} initialVisible={["wind"]}>
        <StartWith styles={windByTemperature} />
        <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", height: "100vh", fontFamily: "system-ui, sans-serif" }}>
          <aside style={{ overflow: "auto", padding: 12, background: "#e4e8ee", display: "grid", gap: 12, alignContent: "start" }}>
            <LayerList />
            <Legend />
          </aside>
          <main style={{ position: "relative" }}>
            <Map bounds={[-125, 24, -66, 50]}>
              <CatalogLayers />
            </Map>
            <MapOverlay position="bottom-left">
              <CatalogTimeSlider />
            </MapOverlay>
          </main>
        </div>
      </PortolanProvider>
    )),
};
