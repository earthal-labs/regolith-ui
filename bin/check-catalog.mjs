#!/usr/bin/env node
// Checks that a server can host a Portolan catalog for the browser (CORS and byte ranges), and that its rasters list a
// projection the map can draw.
// Usage: regolith-check-catalog <catalog.json URL> [--origin https://your.site] [--json]
import { checkCatalog, formatCatalogCheck } from "../dist/core.js";

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--origin");
const at = args.indexOf("--origin");
const origin = at >= 0 ? args[at + 1] : undefined;
if (!url) {
  console.error("Usage: regolith-check-catalog <catalog.json URL> [--origin https://your.site] [--json]");
  process.exit(2);
}
const report = await checkCatalog(url, { origin });
console.log(args.includes("--json") ? JSON.stringify(report, null, 2) : formatCatalogCheck(report));
process.exit(report.ok ? 0 : 1);
