import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "@earthal-labs/regolith-ui/style.css";
import { App } from "./App";
import { CATALOG_URL } from "./config";

// The bundler moves MapLibre's worker; tell MapLibre where it went.
setWorkerUrl(workerUrl);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App catalogUrl={CATALOG_URL} />
  </StrictMode>,
);
