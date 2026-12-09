// Browser smoke test over the built Storybook: every story renders, has no page errors,
// passes axe (WCAG 2.2 AA rules), and gets a screenshot in .artifacts/screens.
//
//   pnpm build-storybook                        (STORYBOOK_CATALOG_URL=... to use a local catalog)
//   node scripts/serve-static.mjs storybook-static 6006 &
//   pnpm smoke                                  (SMOKE_ONLY=data-discovery,feedback for some stories only)
//
// Needs Playwright with Chromium resolvable (`npm i -g playwright` or NODE_PATH pointing at it).
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const base = process.env.STORYBOOK_URL ?? "http://localhost:6006";
const out = resolve(".artifacts/screens");
mkdirSync(out, { recursive: true });
const index = await (await fetch(`${base}/index.json`)).json();
// SMOKE_ONLY=data-discovery,feedback limits the run to stories whose id starts with one of these.
const only = process.env.SMOKE_ONLY?.split(",").filter(Boolean);
const stories = Object.values(index.entries).filter((e) => e.type === "story" && (!only || only.some((p) => e.id.startsWith(p))));
const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];
// Network failures for the basemap are expected where it's blocked; the map falls back to blank.
const ignore = /openfreemap|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|GL Driver|Failed to load resource/;

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failures = 0;
for (const story of stories) {
  for (const vp of viewports) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !ignore.test(m.text()) && errors.push(m.text().slice(0, 300)));
    await page.goto(`${base}/iframe.html?id=${story.id}&viewMode=story`);
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${out}/${story.id}-${vp.name}.png` });
    await page.addScriptTag({ content: axeSource });
    const result = await page.evaluate(() =>
      // eslint-disable-next-line no-undef
      axe.run(document.querySelector("#storybook-root") ?? document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }),
    );
    const violations = result.violations.map((v) => `axe ${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target}`);
    const problems = [...errors, ...violations];
    console.log(`${problems.length ? "FAIL" : "ok  "} ${story.id} [${vp.name}]${problems.map((p) => `\n     ${p}`).join("")}`);
    if (problems.length) failures++;
    await page.close();
  }
}
await browser.close();
process.exit(failures ? 1 : 0);
