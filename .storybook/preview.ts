import type { Decorator, Preview } from "@storybook/react-vite";
import { setWorkerUrl } from "maplibre-gl";
import { createElement, Fragment, useLayoutEffect } from "react";
// MapLibre 6 finds its worker next to its own module, which a bundler moves; point it at the real file.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { BRAND_SWATCHES, brandColorVars } from "../src";
import "../src/styles.css";

setWorkerUrl(workerUrl);

/** Screen sizes in the toolbar's viewport menu: the widths the library is checked at, from a small phone to a wide desktop. */
const viewports = {
  phoneSmall: { name: "Small phone (320)", styles: { width: "320px", height: "640px" }, type: "mobile" },
  phone: { name: "Phone (390)", styles: { width: "390px", height: "844px" }, type: "mobile" },
  tablet: { name: "Tablet (768)", styles: { width: "768px", height: "1024px" }, type: "tablet" },
  laptop: { name: "Laptop (1280)", styles: { width: "1280px", height: "800px" }, type: "desktop" },
  desktop: { name: "Desktop (1600)", styles: { width: "1600px", height: "960px" }, type: "desktop" },
  wide: { name: "Wide desktop (2000)", styles: { width: "2000px", height: "1150px" }, type: "desktop" },
} as const;

/**
 * Toolbar settings that apply to every story: the site's accent colour (as a deployment's brand sets it) and the
 * browser's text size (people who enlarge text should still get a usable layout).
 */
const withSettings: Decorator = (Story, context) => {
  const accent = context.globals.accent as string | undefined;
  const textSize = (context.globals.textSize as string | undefined) ?? "100%";
  useLayoutEffect(() => {
    const root = document.documentElement;
    const vars = brandColorVars(accent && accent !== "default" ? accent : undefined);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    root.style.fontSize = textSize === "100%" ? "" : textSize;
    return () => {
      for (const name of Object.keys(vars)) root.style.removeProperty(name);
      root.style.fontSize = "";
    };
  }, [accent, textSize]);
  return createElement(Fragment, null, createElement(Story));
};

const preview: Preview = {
  decorators: [withSettings],
  parameters: {
    layout: "fullscreen",
    a11y: { test: "error" },
    viewport: { options: viewports },
    controls: { expanded: true, sort: "requiredFirst" },
  },
  globalTypes: {
    accent: {
      description: "Accent colour, as a site's brand sets it",
      toolbar: {
        title: "Accent",
        icon: "paintbrush",
        items: [{ value: "default", title: "Default" }, ...BRAND_SWATCHES.slice(1).map((s) => ({ value: s.value, title: s.label }))],
        dynamicTitle: true,
      },
    },
    textSize: {
      description: "Browser text size",
      toolbar: {
        title: "Text size",
        icon: "zoom",
        items: [
          { value: "87.5%", title: "Small text (87.5%)" },
          { value: "100%", title: "Default text (100%)" },
          { value: "125%", title: "Large text (125%)" },
          { value: "150%", title: "Larger text (150%)" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { accent: "default", textSize: "100%" },
};
export default preview;
