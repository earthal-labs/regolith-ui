import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: ["../stories/**/*.mdx", "../stories/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  framework: { name: "@storybook/react-vite", options: {} },
  staticDirs: [{ from: "../docs/brand", to: "/brand" }],
  core: { disableTelemetry: true },
  // The landing page, then the basic pieces, the per-component playgrounds, then everything else in order. Storybook sorts the index when it builds it.
  storySorts: [{ order: ["Introduction", "Foundations", ["Colours", "Type", "Buttons", "Cards", "Form controls", "Navigation"], "Playground", "*"] }],
};
export default config;
