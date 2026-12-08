import type { Preview } from "@storybook/react-vite";
import { setWorkerUrl } from "maplibre-gl";
// MapLibre 6 finds its worker next to its own module, which a bundler moves; point it at the real file.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "../src/styles.css";

setWorkerUrl(workerUrl);

const preview: Preview = {
  parameters: {
    layout: "fullscreen",
    a11y: { test: "error" },
  },
};
export default preview;
