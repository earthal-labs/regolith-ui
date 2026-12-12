import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogLayers, DEFAULT_BASEMAPS, FeatureInfo, Legend, Map, MapOverlay, PortolanProvider } from "../../src";
import { CATALOG_URL } from "../catalog";
import { hidden, LAYERS, storyArg, looseArgTypes, asStoryComponent } from "../support/controls";

interface Args {
  basemap: string;
  zoom: number;
  longitude: number;
  latitude: number;
  layers: string[];
  zoomControl: boolean;
  scale: boolean | "metric" | "imperial";
  fullscreen: boolean;
  geolocate: boolean;
  legend: boolean;
  height: number;
}

const meta = {
  title: "Map/Map",
  // The story drives the component through its own args (below), so they differ from its props.
  component: asStoryComponent<Args>(Map),
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  args: {
    basemap: "none",
    zoom: 3,
    longitude: -96,
    latitude: 38,
    layers: ["boundaries/us-counties"],
    zoomControl: true,
    scale: "metric",
    fullscreen: false,
    geolocate: false,
    legend: true,
    height: 560,
  },
  argTypes: looseArgTypes<Args>({
    basemap: {
      control: "select",
      options: ["none", ...DEFAULT_BASEMAPS.map((b) => b.id)],
      description: "Background map. Read once, when the map opens: remount the story (or reload) after changing it.",
    },
    zoom: { control: { type: "range", min: 0, max: 14, step: 0.5 }, description: "Starting zoom, read when the map opens." },
    longitude: { control: { type: "number", min: -180, max: 180, step: 1 }, description: "Starting centre (`center`), read when the map opens." },
    latitude: { control: { type: "number", min: -85, max: 85, step: 1 }, description: "Starting centre (`center`), read when the map opens." },
    layers: storyArg("Catalog collections drawn on the map (PortolanProvider `initialVisible`).", { type: "check" }),
    zoomControl: { control: "boolean", description: "`controls.zoom`: the zoom buttons." },
    scale: { control: "inline-radio", options: [false, "metric", "imperial"], description: "`controls.scale`: the scale bar." },
    fullscreen: { control: "boolean", description: "`controls.fullscreen`." },
    geolocate: { control: "boolean", description: "`controls.geolocate`: find me." },
    legend: storyArg("Show a Legend over the map.", "boolean"),
    height: storyArg("Height of the map, in pixels.", { type: "range", min: 240, max: 1100, step: 10 }),
    children: hidden,
    onLoad: hidden,
    options: hidden,
    style: hidden,
    controls: hidden,
  }),
  render: (args) => {
    const basemap = args.basemap === "none" ? null : DEFAULT_BASEMAPS.find((b) => b.id === args.basemap)?.style;
    // A key from the start-up settings: a change remounts the map, since center, zoom and basemap are read once.
    const key = [args.basemap, args.zoom, args.longitude, args.latitude, args.layers.join()].join("|");
    return (
      <PortolanProvider key={key} catalogUrl={CATALOG_URL} initialVisible={args.layers}>
        <div style={{ height: args.height, position: "relative" }}>
          <Map
            label="Playground map"
            basemap={basemap}
            center={[args.longitude, args.latitude]}
            zoom={args.zoom}
            controls={{ zoom: args.zoomControl, scale: args.scale, fullscreen: args.fullscreen, geolocate: args.geolocate }}
          >
            <CatalogLayers />
            <FeatureInfo />
            {args.legend ? (
              <MapOverlay position="top-left">
                <Legend />
              </MapOverlay>
            ) : null}
          </Map>
        </div>
      </PortolanProvider>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A map with catalog layers. Pick layers, the start view, the basemap and which controls show. */
export const Playground: Story = { argTypes: { layers: { options: LAYERS } } };
