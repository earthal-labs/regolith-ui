// Rewrites the component reference (docs/reference.md and the gallery's Reference page) from src/index.ts and the doc
// comments. `pnpm test` fails when they are out of date. See scripts/lib/reference.mjs.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildReference, repoRoot } from "./lib/reference.mjs";

const files = await buildReference(repoRoot);
for (const [path, text] of Object.entries(files)) {
  writeFileSync(join(repoRoot, path), text);
  console.log(`wrote ${path}`);
}
