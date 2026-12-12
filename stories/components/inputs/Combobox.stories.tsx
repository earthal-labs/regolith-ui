import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Combobox } from "../../../src";

const meta = {
  title: "Components/Inputs/Combobox",
  component: Combobox,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof Combobox>;
export default meta;
type Story = StoryObj<typeof meta>;

const PLACES = ["Annapolis", "Baltimore", "Boston", "Denver", "Washington"];

/** Type to filter, arrow keys to move, Enter to choose (the WAI-ARIA combobox pattern). `PlaceSearch` and `FeatureSearch` are built on it. */
export const Playground: Story = {
  args: { label: "Go to a place", query: "", options: [], onQueryChange: () => {}, onChoose: () => {} },
  render: function Render() {
    const [query, setQuery] = useState("");
    const matches = PLACES.filter((p) => p.toLowerCase().includes(query.toLowerCase()));
    return (
      <div style={{ maxInlineSize: 420, minBlockSize: 260 }}>
        <Combobox
          label="Go to a place"
          placeholder="Type a city"
          query={query}
          onQueryChange={setQuery}
          options={query ? matches.map((p) => ({ key: p, title: p, detail: "City" })) : []}
          emptyText={query ? "No matches" : undefined}
          onChoose={(i) => setQuery(matches[i] ?? query)}
        />
      </div>
    );
  },
};
