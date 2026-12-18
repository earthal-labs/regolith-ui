import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative paths, so the built site works from any folder: a domain's root, or a project page such as
// https://<user>.github.io/<repo>/.
// The map library alone is over 500 kB, so Vite's chunk-size warning would always fire.
export default defineConfig({ base: "./", plugins: [react()], build: { chunkSizeWarningLimit: 2000 } });
