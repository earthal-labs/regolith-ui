import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const external = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "maplibre-gl",
  "pmtiles",
  "hyparquet",
  "hyparquet-compressors",
  "@clerk/react",
  "@geomatico/maplibre-cog-protocol",
  "geotiff",
  "lucide-react",
  "@protomaps/basemaps",
  "proj4",
];

export default defineConfig({
  plugins: [react()],
  // The GeoTIFF decode worker is inlined (a blob worker) with geotiff bundled into it, so consumers need no worker
  // file or bundler setup. One file: geotiff loads its decoders with dynamic imports.
  worker: { format: "es", rollupOptions: { output: { codeSplitting: false } } },
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, "src/index.ts"),
        core: resolve(import.meta.dirname, "src/core.ts"),
        "style-entry": resolve(import.meta.dirname, "src/style-entry.ts"),
        clerk: resolve(import.meta.dirname, "src/clerk.ts"),
        oidc: resolve(import.meta.dirname, "src/oidc.ts"),
      },
      formats: ["es"],
      cssFileName: "regolith-ui",
    },
    rollupOptions: {
      external: (id) => external.some((e) => id === e || id.startsWith(`${e}/`)),
    },
    sourcemap: true,
    emptyOutDir: true,
  },
});
