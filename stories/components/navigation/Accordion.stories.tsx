import type { Meta, StoryObj } from "@storybook/react-vite";
import { Accordion, AccordionItem } from "../../../src";

const meta = {
  title: "Components/Navigation/Accordion",
  component: AccordionItem,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof AccordionItem>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Sections that open and close, each with an optional count or note beside its heading. */
export const Playground: Story = {
  args: { heading: "Boundaries", children: null },
  render: () => (
    <div style={{ maxInlineSize: 420 }}>
      <Accordion>
        <AccordionItem heading="Boundaries" meta="3">
          <p className="rgl-muted">US counties, Netherlands provinces, Boston open space.</p>
        </AccordionItem>
        <AccordionItem heading="Imagery" meta="2" defaultOpen={false}>
          <p className="rgl-muted">A single COG and a set of scenes.</p>
        </AccordionItem>
        <AccordionItem heading="Licence" defaultOpen={false}>
          <p className="rgl-muted">CC-BY-4.0: use it for anything, with credit.</p>
        </AccordionItem>
      </Accordion>
    </div>
  ),
};
