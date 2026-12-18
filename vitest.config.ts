import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // The starter app (starter/) imports the library by its package name; its test runs it against this checkout.
  resolve: { alias: [{ find: /^@earthal-labs\/regolith-ui$/, replacement: new URL("./src/index.ts", import.meta.url).pathname }] },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.mjs", "starter/**/*.test.{ts,tsx}"],
    css: false,
  },
});
