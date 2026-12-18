import type { Decorator, Preview } from "@storybook/react-vite";
import { setWorkerUrl } from "maplibre-gl";
import { createElement, Fragment, useLayoutEffect } from "react";
// MapLibre 6 finds its worker next to its own module, which a bundler moves; point it at the real file.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { BRAND_SWATCHES, I18nProvider, INTERFACE_LANGUAGES, brandColorVars } from "../src";
import "../src/styles.css";
// The ready-made themes, and the free fonts they name (an app loads its own).
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/merriweather/400.css";
import "@fontsource/merriweather/700.css";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/public-sans/700.css";
import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import "@fontsource/source-sans-3/700.css";
import "../src/themes/federal.css";
import "../src/themes/glass.css";
import "../src/themes/space-agency.css";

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
  // Stories that set their own theme (the Theming section) opt out with `parameters: { ownTheme: true }`.
  const theme = context.parameters.ownTheme ? "default" : ((context.globals.theme as string | undefined) ?? "default");
  useLayoutEffect(() => {
    const root = document.documentElement;
    const vars = brandColorVars(accent && accent !== "default" ? accent : undefined);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    root.style.fontSize = textSize === "100%" ? "" : textSize;
    // A ready-made theme is one class on any ancestor; <html> here, so the page behind the story takes it too.
    if (theme !== "default") root.classList.add(`rgl-theme-${theme}`);
    return () => {
      for (const name of Object.keys(vars)) root.style.removeProperty(name);
      root.style.fontSize = "";
      if (theme !== "default") root.classList.remove(`rgl-theme-${theme}`);
    };
  }, [accent, textSize, theme]);
  // The interface language: components take it from I18nProvider; templates from the visitor's saved choice, as on a site.
  const language = (context.globals.language as string | undefined) ?? "auto";
  if (language !== "auto") {
    try {
      localStorage.setItem("rgl-language", language);
    } catch {
      // storage off: components still follow the provider
    }
    return createElement(I18nProvider, { language, children: createElement(Story) });
  }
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
    theme: {
      description: "A ready-made theme from src/themes, applied to the whole page",
      toolbar: {
        title: "Theme",
        icon: "paintbrush",
        items: [
          { value: "default", title: "Default theme" },
          { value: "space-agency", title: "Space agency" },
          { value: "glass", title: "Glass" },
          { value: "federal", title: "US federal" },
        ],
        dynamicTitle: true,
      },
    },
    accent: {
      description: "Accent colour, as a site's brand sets it",
      toolbar: {
        title: "Accent",
        icon: "contrast",
        items: [{ value: "default", title: "Default" }, ...BRAND_SWATCHES.slice(1).map((s) => ({ value: s.value, title: s.label }))],
        dynamicTitle: true,
      },
    },
    language: {
      description: "Interface language",
      toolbar: {
        title: "Language",
        icon: "globe",
        items: [{ value: "auto", title: "Browser language" }, ...INTERFACE_LANGUAGES.map((l) => ({ value: l.code, title: l.name }))],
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
  initialGlobals: { theme: "default", accent: "default", language: "auto", textSize: "100%" },
};
export default preview;
