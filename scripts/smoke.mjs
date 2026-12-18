// Browser smoke test over the built Storybook: every story renders, has no page errors,
// passes axe (WCAG 2.2 AA rules), and gets a screenshot in .artifacts/screens.
//
//   pnpm build-storybook                        (STORYBOOK_CATALOG_URL=... to use a local catalog)
//   node scripts/serve-static.mjs storybook-static 6006 &
//   pnpm smoke                                  (SMOKE_ONLY=components-buttons,catalog for some stories only)
//   SMOKE_THEME=glass pnpm smoke                (every story in a ready-made theme from src/themes, as the toolbar sets it)
//   SMOKE_LANGUAGE=de pnpm smoke                (every story with the interface in another language)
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
// SMOKE_ONLY=components-buttons,catalog limits the run to stories whose id starts with one of these.
const only = process.env.SMOKE_ONLY?.split(",").filter(Boolean);
const theme = process.env.SMOKE_THEME;
const language = process.env.SMOKE_LANGUAGE;
const globals = [theme ? `theme:${theme}` : "", language ? `language:${language}` : ""].filter(Boolean).join(";");
const suffix = [theme, language].filter(Boolean).join("-");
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
    await page.goto(`${base}/iframe.html?id=${story.id}&viewMode=story${globals ? `&globals=${globals}` : ""}`);
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${out}/${story.id}-${vp.name}${suffix ? `-${suffix}` : ""}.png` });
    await page.addScriptTag({ content: axeSource });
    const result = await page.evaluate(() =>
      // eslint-disable-next-line no-undef
      axe.run(document.querySelector("#storybook-root") ?? document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }),
    );
    const violations = result.violations.map((v) => `axe ${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target}`);
    // axe leaves an open modal's contrast as "incomplete" (it sits in the top layer), so check dialog buttons here:
    // a page's dark-band styles once leaked into a dialog opened from it and drew Cancel white on white.
    const dialogButtons = await page.evaluate(() => {
      const rgb = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const lum = ([r, g, b]) => {
        const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const bad = [];
      for (const btn of document.querySelectorAll("dialog[open] .rgl-button")) {
        if (!btn.getClientRects().length) continue;
        // The button's own fill over the dialog's (white or the theme's surface).
        const [r, g, b, a = 1] = rgb(getComputedStyle(btn).backgroundColor);
        const [dr, dg, db] = rgb(getComputedStyle(btn.closest("dialog")).backgroundColor);
        const bg = [r * a + dr * (1 - a), g * a + dg * (1 - a), b * a + db * (1 - a)];
        const fg = rgb(getComputedStyle(btn).color);
        const [l1, l2] = [lum(fg), lum(bg)].sort((x, y) => y - x);
        const ratio = (l1 + 0.05) / (l2 + 0.05);
        if (ratio < 3) bad.push(`dialog button "${btn.textContent.trim()}" contrast ${ratio.toFixed(2)}`);
      }
      return bad;
    });
    // Copy buttons change colour after a click while the pointer still rests on them, a state axe never sees. A primary
    // button once kept its blue hover fill under the green tick and text (v0.60.2): read it hovered, after the click.
    const copyButtons = [];
    if (vp.name === "desktop" && story.id.startsWith("components-buttons-copybutton")) {
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      for (const btn of await page.locator("#storybook-root button:visible").all()) {
        await btn.hover();
        await btn.click();
        await page.waitForTimeout(150);
        const ratio = await btn.evaluate((el) => {
          const rgb = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
          const lum = ([r, g, b]) => {
            const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const s = getComputedStyle(el);
          const [l1, l2] = [lum(rgb(s.color)), lum(rgb(s.backgroundColor))].sort((x, y) => y - x);
          return (l1 + 0.05) / (l2 + 0.05);
        });
        if (ratio < 4.5)
          copyButtons.push(`copied button "${(await btn.getAttribute("aria-label")) ?? (await btn.textContent())}" hovered contrast ${ratio.toFixed(2)}`);
      }
    }
    const problems = [...errors, ...violations, ...dialogButtons, ...copyButtons];
    console.log(`${problems.length ? "FAIL" : "ok  "} ${story.id} [${vp.name}${suffix ? `, ${suffix}` : ""}]${problems.map((p) => `\n     ${p}`).join("")}`);
    if (problems.length) failures++;
    await page.close();
  }
}
await browser.close();
process.exit(failures ? 1 : 0);
