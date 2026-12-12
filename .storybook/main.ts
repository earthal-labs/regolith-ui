import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: ["../stories/**/*.mdx", "../stories/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  framework: { name: "@storybook/react-vite", options: {} },
  staticDirs: [{ from: "../docs/brand", to: "/brand" }],
  core: { disableTelemetry: true },
  // The order of the gallery's sidebar: from the base pieces up to whole apps, the way the package's exports are grouped.
  storySorts: [
    {
      order: [
        "Introduction",
        "Getting started",
        "Reference",
        "Foundations",
        "Theming",
        ["Guide", "Themes"],
        "Components",
        ["Buttons", "Inputs", "Feedback", "Overlays", "Navigation", "Data display"],
        "Layout",
        ["Stack and Group", "Panel", "PageHeader", "Shell", "ActionBar", "MapOverlay"],
        "Map",
        ["Map", "Layers", "Time", "TimeSlider", "Animated and wind layers", "Tools", "CompareMaps", "PointForecast", "PlaceSearch"],
        "Data",
        "Catalog",
        ["DataCatalog", "DatasetCard", "CatalogHero", "CatalogBrowser and gallery"],
        "Portal",
        "Web maps",
        "Templates",
        ["CatalogExplorerApp", "CatalogPortalApp", "DataViewerApp", "TimeViewerApp", "DashboardApp", "StoryMapApp", "EmbedMapApp"],
        "*",
      ],
    },
  ],
};
export default config;
