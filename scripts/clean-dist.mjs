// The CSS-only entry leaves an empty JS chunk behind; drop it so only regolith-ui.css ships. Then copy the ready-made
// themes (src/themes/*.css), which consumers import one by one after the main stylesheet.
import { cpSync, rmSync } from "node:fs";
for (const f of ["dist/style-entry.js", "dist/style-entry.js.map"]) rmSync(f, { force: true });
cpSync("src/themes", "dist/themes", { recursive: true });
