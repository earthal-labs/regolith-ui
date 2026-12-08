// The CSS-only entry leaves an empty JS chunk behind; drop it so only regolith-ui.css ships.
import { rmSync } from "node:fs";
for (const f of ["dist/style-entry.js", "dist/style-entry.js.map"]) rmSync(f, { force: true });
