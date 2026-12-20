// Layout check over the built Storybook, at phone, tablet and desktop sizes: the responsive bugs a screenshot hides
// until someone opens the page on a phone.
//
//   - page-overflow-x   the page scrolls sideways (something is wider than the screen)
//   - offscreen         a visible element pokes past the right or left edge of the screen
//   - page-scroll       a full-screen app (map, template) scrolls as a page: a stray scrollbar on a one-screen layout
//   - nested-scroll     a scrollbar inside a scrollbar: a box scrolls while the page also scrolls
//   - layout-shift      content moved after first paint (cumulative layout shift above 0.05)
//   - tap-target        a button or link smaller than 24 x 24 CSS px on a phone (WCAG 2.5.8)
//   - clipped-text      text cut off without an ellipsis
//   - spill             a layout region (sidebar, bottom strip, sheet) whose content runs out of its box and over
//                       the next region, because the box has a fixed height but doesn't scroll or clip
//
//   pnpm build-storybook && node scripts/serve-static.mjs storybook-static 6006 &
//   pnpm layout                          (LAYOUT_ONLY=portal,templates to pick stories; LAYOUT_SHOTS=1 for screenshots)
//   LAYOUT_LANGUAGE=ar pnpm layout       (the interface in another language: right to left, or longer words)
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.STORYBOOK_URL ?? "http://localhost:6006";
const only = process.env.LAYOUT_ONLY?.split(",").filter(Boolean);
const shots = process.env.LAYOUT_SHOTS === "1";
const language = process.env.LAYOUT_LANGUAGE;
const out = resolve(".artifacts/layout");
if (shots) mkdirSync(out, { recursive: true });
const index = await (await fetch(`${base}/index.json`)).json();
const stories = Object.values(index.entries).filter((e) => e.type === "story" && (!only || only.some((p) => e.id.startsWith(p))));
const viewports = [
  { name: "phone-small", width: 320, height: 568, touch: true },
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "tablet", width: 768, height: 1024, touch: true },
  { name: "desktop", width: 1280, height: 800, touch: false },
];
// Stories that are a whole app filling the screen: these must never scroll as a page.
const fullScreen =
  /^(templates-(catalogexplorerapp--catalog-explorer|dataviewerapp|timeviewerapp|dashboardapp)|map-time--(explorer|simple|catalog-chosen|days)|map-animated-and-wind-layers--(national|wind)|web-maps--(map-viewer|new-map|view-only)|templates-catalogportalapp--portal-dataset-view|portal-site-and-organization--map-with-site-bar|layout-shell)/;

/** Runs in the page; returns problems as strings. */
function inspect({ full, touch }) {
  const problems = [];
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const root = document.scrollingElement;
  const name = (el) => {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    const label = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 24) || "";
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}${label ? ` "${label}"` : ""}`;
  };
  const shown = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  /** Is the element inside something that clips or scrolls sideways (so poking past the screen is fine)? */
  const clippedX = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox !== "visible") {
        const r = p.getBoundingClientRect();
        if (r.right <= vw + 1 && r.left >= -1) return true;
      }
    }
    return false;
  };
  // Elements hidden by design: off-screen skip links, visually hidden labels, maps' own canvases.
  const ignore = (el) =>
    el.closest(".maplibregl-canvas-container, .maplibregl-ctrl-attrib-inner, [aria-hidden='true'], .rgl-visually-hidden, .rgl-sr-only, .sr-only") !== null;

  if (root.scrollWidth > vw + 1) problems.push(`page-overflow-x: page is ${root.scrollWidth}px wide on a ${vw}px screen`);
  if (full && root.scrollHeight > vh + 1) problems.push(`page-scroll: full-screen layout scrolls (${root.scrollHeight}px tall on ${vh}px)`);

  const all = [...document.body.querySelectorAll("*")];
  const offscreen = [];
  for (const el of all) {
    if (ignore(el) || !shown(el)) continue;
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 1 || r.left < -1) && getComputedStyle(el).position !== "fixed" && !clippedX(el)) offscreen.push(el);
  }
  // Report the outermost offenders only.
  for (const el of offscreen.filter((e) => !offscreen.some((o) => o !== e && o.contains(e))).slice(0, 4)) {
    const r = el.getBoundingClientRect();
    problems.push(`offscreen: ${name(el)} spans ${Math.round(r.left)}..${Math.round(r.right)} on a ${vw}px screen`);
  }

  // Content spilling out of a fixed-height region that neither scrolls nor clips draws over its neighbours (the data
  // viewer's table once covered the filter panel on phones).
  for (const el of document.querySelectorAll(".rgl-shell__start, .rgl-shell__end, .rgl-shell__bottom, .rgl-shell__main, .rgl-panel__body, .rgl-sheet")) {
    if (!shown(el)) continue;
    const cs = getComputedStyle(el);
    if (/(auto|scroll|hidden|clip)/.test(cs.overflowY)) continue;
    if (el.scrollHeight > el.clientHeight + 2)
      problems.push(`spill: ${name(el)} holds ${el.scrollHeight}px of content in a ${el.clientHeight}px box that neither scrolls nor clips`);
  }

  const pageScrolls = root.scrollHeight > vh + 1;
  for (const el of all) {
    if (ignore(el) || !shown(el)) continue;
    const cs = getComputedStyle(el);
    const scrollsY = /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (scrollsY && pageScrolls && el.clientHeight > vh * 0.5) problems.push(`nested-scroll: ${name(el)} scrolls inside a scrolling page`);
    if (
      /(hidden|clip)/.test(cs.overflowX) &&
      cs.textOverflow !== "ellipsis" &&
      el.clientWidth > 1 &&
      el.scrollWidth > el.clientWidth + 2 &&
      el.children.length === 0 &&
      el.textContent.trim()
    )
      problems.push(`clipped-text: ${name(el)} is cut off (${el.scrollWidth}px of text in ${el.clientWidth}px)`);
  }

  if (touch) {
    const small = [];
    for (const el of document.body.querySelectorAll("button, a[href], [role=button], [role=tab], [role=menuitem], input[type=checkbox], input[type=radio]")) {
      if (ignore(el) || !shown(el) || el.matches("p a, .maplibregl-ctrl-attrib a") || el.closest("label")) continue;
      // A link stretched over its card (::after inset 0) is as big as the card.
      if (getComputedStyle(el, "::after").position === "absolute") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 24) small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    if (small.length) problems.push(`tap-target: ${small.length} under 24px: ${small.slice(0, 3).join("; ")}`);
  }

  const cls = (window.__cls ?? 0).toFixed(3);
  if (Number(cls) > 0.05) problems.push(`layout-shift: CLS ${cls}${window.__clsSources ? ` (${window.__clsSources.slice(0, 2).join(", ")})` : ""}`);
  return [...new Set(problems)];
}

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failing = 0;
for (const story of stories) {
  const full = fullScreen.test(story.id);
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch, isMobile: vp.touch && vp.width < 700 });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__cls = 0;
      window.__clsSources = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.hadRecentInput) continue;
          window.__cls += e.value;
          for (const s of e.sources ?? []) {
            const n = s.node;
            if (n && n.nodeType === 1) window.__clsSources.push(`${n.tagName.toLowerCase()}.${String(n.className).split(" ")[0]}`);
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(`${base}/iframe.html?id=${story.id}&viewMode=story${language ? `&globals=language:${language}` : ""}`);
    await page.waitForTimeout(Number(process.env.LAYOUT_WAIT ?? 4000));
    const problems = await page.evaluate(inspect, { full, touch: vp.touch });
    if (shots) await page.screenshot({ path: `${out}/${story.id}-${vp.name}.png` });
    if (problems.length) {
      failing++;
      console.log(`FAIL ${story.id} [${vp.name}]${problems.map((p) => `\n     ${p}`).join("")}`);
    } else if (process.env.LAYOUT_VERBOSE) console.log(`ok   ${story.id} [${vp.name}]`);
    await context.close();
  }
}
await browser.close();
console.log(failing ? `${failing} story/size pairs have layout problems.` : "No layout problems found.");
process.exit(failing ? 1 : 0);
