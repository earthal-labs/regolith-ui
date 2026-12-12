import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { CatalogHero } from "../../src";
import { hidden, storyArg } from "../support/controls";
import { useState } from "react";

type Args = Parameters<typeof CatalogHero>[0] & { showTopics: boolean; showStats: boolean };

const meta = {
  title: "Catalog/CatalogHero",
  component: CatalogHero,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  args: {
    title: "Weather and climate data",
    text: "Forecasts, observations and boundaries for the United States.",
    placeholder: "Search datasets, places, variables",
    headingLevel: 1,
    query: "",
    loading: false,
    showTopics: true,
    showStats: true,
    onQuery: () => undefined,
  },
  argTypes: {
    title: { control: "text" },
    text: { control: "text" },
    headingLevel: { control: "inline-radio", options: [1, 2] },
    showTopics: storyArg("Topic shortcuts under the search (`topics`).", "boolean"),
    showStats: storyArg("Numbers under the search (`stats`).", "boolean"),
    onQuery: hidden,
    onTopic: hidden,
    topics: hidden,
    stats: hidden,
    selectedTopics: hidden,
  },
  render: function Render({ showTopics, showStats, ...args }) {
    const [current, update] = useArgs();
    const selectedTopics = (current.selectedTopics as string[] | undefined) ?? [];
    return (
      <CatalogHero
        {...args}
        onQuery={(query) => update({ query })}
        topics={showTopics ? ["temperature", "forecast", "wind", "precipitation", "heat"] : undefined}
        selectedTopics={selectedTopics}
        onTopic={(t) => update({ selectedTopics: selectedTopics.includes(t) ? selectedTopics.filter((x) => x !== t) : [...selectedTopics, t] })}
        stats={
          showStats
            ? [
                { label: "datasets", value: 12 },
                { label: "providers", value: 6 },
              ]
            : undefined
        }
      />
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The dark band that opens a catalog. Try a long title, no stats, or the loading state. */
export const Playground: Story = {};

/** The search band on its own, with topic shortcuts and headline numbers. */
export const Hero: Story = {
  name: "CatalogHero",
  render: function Render() {
    const [q, setQ] = useState("");
    const [topics, setTopics] = useState<string[]>(["forecast"]);
    return (
      <CatalogHero
        title="Weather and climate data"
        text="Forecasts, observations and boundaries for the United States, ready for the map."
        query={q}
        onQuery={setQ}
        topics={["temperature", "forecast", "wind", "precipitation", "heat"]}
        selectedTopics={topics}
        onTopic={(t) => setTopics((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]))}
        stats={[
          { value: 12, label: "datasets" },
          { value: 6, label: "providers" },
        ]}
      />
    );
  },
};
