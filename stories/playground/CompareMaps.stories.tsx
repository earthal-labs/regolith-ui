import type { Meta, StoryObj } from "@storybook/react-vite";
import { CompareMaps, PortolanProvider } from "../../src";
import { CATALOG_URL } from "../catalog";
import { hidden, LAYERS, storyArg, looseArgTypes, asStoryComponent } from "./controls";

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
  title: "Playground/CompareMaps",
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
