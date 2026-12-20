import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "@earthal-labs/regolith-ui/style.css";

// What every page of the site needs once, before it renders: the library's styles, and where the bundler put
// MapLibre's worker. A second page (a map page, say) imports this file first, as main.tsx does.
setWorkerUrl(workerUrl);
