import { addons } from "storybook/manager-api";
import { create } from "storybook/theming/create";

// The gallery's own frame: the library's logo and accent colour in the sidebar.
addons.setConfig({
  theme: create({
    base: "light",
    brandTitle: "Regolith-UI",
    brandUrl: "https://github.com/earthal-labs/regolith-ui",
    brandImage: "brand/regolith-ui-logo.svg",
    brandTarget: "_blank",
    colorSecondary: "#1d5fb8",
    fontBase: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  }),
  sidebar: { showRoots: false },
});
