import type { Meta, StoryObj } from "@storybook/react-vite";
import { PortolanProvider, TimeSlider } from "../../src";
import { CATALOG_URL } from "../catalog";
import { Frame, frameWidthArg, hidden, storyArg, looseArgTypes, asStoryComponent } from "../support/controls";

interface Args {
  steps: number;
  spacing: number;
  start: "first" | "latest";
  autoplay: boolean;
  interval: number;
  label: string;
  width: number;
}

const meta = {
  title: "Map/TimeSlider",
  // The story drives the component through its own args (below), so they differ from its props.
  component: asStoryComponent<Args>(TimeSlider),
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { steps: 24, spacing: 1, start: "first", autoplay: false, interval: 800, label: "Forecast hour", width: 480 },
  argTypes: looseArgTypes<Args>({
    steps: storyArg("How many times (`times`).", { type: "range", min: 2, max: 240 }),
    spacing: storyArg("Hours between times.", { type: "select" }),
    start: { control: "inline-radio", options: ["first", "latest"] },
    interval: { control: { type: "range", min: 100, max: 3000, step: 100 }, description: "Milliseconds per step when playing." },
    width: frameWidthArg,
    times: hidden,
    format: hidden,
    onChange: hidden,
    collectionId: hidden,
  }),
  render: (a) => {
    const t0 = Date.UTC(2026, 6, 1);
    const times = Array.from({ length: a.steps }, (_, i) => new Date(t0 + i * a.spacing * 3600_000).toISOString());
    return (
      <PortolanProvider key={[a.steps, a.spacing, a.start, a.autoplay].join("|")} catalogUrl={CATALOG_URL}>
        <Frame width={a.width}>
          <TimeSlider times={times} label={a.label} start={a.start} autoplay={a.autoplay} interval={a.interval} timeZone="UTC" />
        </Frame>
      </PortolanProvider>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Steps through a list of times. Try many steps, daily spacing, or a narrow frame: tick labels thin out to fit. */
export const Playground: Story = { argTypes: { spacing: { options: [1, 3, 6, 24] } } };
