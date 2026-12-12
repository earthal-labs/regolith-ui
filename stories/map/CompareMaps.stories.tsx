import type { Meta, StoryObj } from "@storybook/react-vite";
import { CompareMaps, PortolanProvider, CatalogTimeSlider, HoverInfo, Legend, MapOverlay, Shell } from "../../src";
import { CATALOG_URL, TS_CATALOG_URL } from "../catalog";
import { hidden, LAYERS, storyArg, looseArgTypes, asStoryComponent } from "../support/controls";
import { needsCatalog } from "../support/needsCatalog";

interface Args {
  mode: "swipe" | "side-by-side";
  position: number;
  showModeSwitch: boolean;
  leftLayer: string;
  rightLayer: string;
  pickers: boolean;
  height: number;
}

const meta = {
  title: "Map/CompareMaps",
  // The story drives the component through its own args (below), so they differ from its props.
  component: asStoryComponent<Args>(CompareMaps),
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  args: { mode: "swipe", position: 0.5, showModeSwitch: true, leftLayer: LAYERS[0]!, rightLayer: LAYERS[1]!, pickers: true, height: 560 },
  argTypes: looseArgTypes<Args>({
    mode: { control: "inline-radio", options: ["swipe", "side-by-side"] },
    position: { control: { type: "range", min: 0.05, max: 0.95, step: 0.05 }, description: "Where the divider starts, 0 to 1." },
    leftLayer: storyArg("Left map's layer (`left.layers`).", { type: "select" }),
    rightLayer: storyArg("Right map's layer (`right.layers`).", { type: "select" }),
    pickers: storyArg("Offer a layer picker on each side (`choices`).", "boolean"),
    height: storyArg("Height, in pixels.", { type: "range", min: 240, max: 1100, step: 10 }),
    left: hidden,
    right: hidden,
    choices: hidden,
    overlay: hidden,
  }),
  render: (a) => (
    <PortolanProvider key={[a.leftLayer, a.rightLayer, a.position, a.pickers].join("|")} catalogUrl={CATALOG_URL}>
      <div style={{ height: a.height }}>
        <CompareMaps
          left={{ layers: [a.leftLayer] }}
          right={{ layers: [a.rightLayer] }}
          choices={a.pickers ? undefined : []}
          mode={a.mode}
          position={a.position}
          showModeSwitch={a.showModeSwitch}
          center={[-96, 38]}
          zoom={3}
        />
      </div>
    </PortolanProvider>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Two maps, a swipe divider or side by side, panning together. Drag the divider or focus it and use the arrow keys. */
export const Playground: Story = { argTypes: { leftLayer: { options: LAYERS }, rightLayer: { options: LAYERS } } };

const US: [number, number, number, number] = [-125, 24, -66.5, 49.6];

/**
 * `<CompareMaps>`: the same forecast at two resolutions. Drag the divider (or focus it and use the arrow keys); both maps
 * pan and zoom together, and the one time slider plays both.
 */
export const CoarseAndSharpened: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!}>
        <Shell bottom={<CatalogTimeSlider />}>
          <CompareMaps
            left={{ layers: ["grid-temp-coarse"], label: "Coarse" }}
            right={{ layers: ["grid-temp"], label: "Sharpened" }}
            choices={[]}
            bounds={US}
            overlay={(side) =>
              side === "right" ? (
                <MapOverlay position="bottom-right">
                  <Legend />
                </MapOverlay>
              ) : null
            }
          />
        </Shell>
      </PortolanProvider>
    )),
};

/** Side by side, with a layer picker on each side: any two layers in the catalog, here temperature against gusts. */
export const SideBySide: Story = {
  render: () =>
    needsCatalog(() => (
      <PortolanProvider catalogUrl={TS_CATALOG_URL!}>
        <Shell bottom={<CatalogTimeSlider />}>
          <CompareMaps mode="side-by-side" left={{ layers: ["grid-temp"] }} right={{ layers: ["gust"] }} bounds={US} />
        </Shell>
      </PortolanProvider>
    )),
};

/** Vector layers too: counties on one side, countries on the other. Hover either map for names. */
export const TwoVectorLayers: Story = {
  render: () => (
    <PortolanProvider catalogUrl={CATALOG_URL}>
      <div style={{ height: "100vh" }}>
        <CompareMaps
          left={{ layers: ["boundaries/us-counties"] }}
          right={{ layers: ["reference/natural-earth-countries"] }}
          position={40}
          bounds={US}
          overlay={() => <HoverInfo />}
        />
      </div>
    </PortolanProvider>
  ),
};
