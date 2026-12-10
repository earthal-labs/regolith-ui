// Alignment check over the built Storybook: measures, in CSS pixels, how far icons sit from the centre of the text
// beside them, how far labels sit from the centre of their pill, button or avatar, and whether controls in one row
// share a height. Text is measured optically: the middle of its capital letters (baseline minus half the cap height,
// from the font's own metrics), not its line box.
//
//   pnpm build-storybook && node scripts/serve-static.mjs storybook-static 6006 &
//   pnpm align                                   (ALIGN_ONLY=feedback,data-discovery to pick stories; ALIGN_TOLERANCE=0.75)
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.STORYBOOK_URL ?? "http://localhost:6006";
const tolerance = Number(process.env.ALIGN_TOLERANCE ?? 0.75);
const only = (process.env.ALIGN_ONLY ?? "feedback-and-states,data-discovery").split(",").filter(Boolean);
const index = await (await fetch(`${base}/index.json`)).json();
const stories = Object.values(index.entries).filter((e) => e.type === "story" && only.some((p) => e.id.startsWith(p)));
const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

// Runs in the page. Returns every measurement with whether it passes.
function measure(tolerance) {
  const out = [];
  const capCache = new Map();
  const ctx = document.createElement("canvas").getContext("2d");
  const capHeight = (el) => {
    const cs = getComputedStyle(el);
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if (!capCache.has(font)) {
      ctx.font = font;
      capCache.set(font, ctx.measureText("H").actualBoundingBoxAscent);
    }
    return capCache.get(font);
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    // 1 x 1 px is the visually hidden pattern (a label kept only as an accessible name), however it is spelled.
    if (r.width <= 1 || r.height <= 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && !el.closest(".rgl-visually-hidden,[hidden]");
  };
  // Optical middle of a text node's first line: baseline minus half the cap height.
  const textMiddle = (node) => {
    // Wrap the text so the probe shares its line box (a bare probe in a flex container becomes its own flex item).
    const wrap = document.createElement("span");
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    node.before(wrap);
    wrap.append(node, probe);
    const baseline = probe.getBoundingClientRect().bottom;
    wrap.before(node);
    wrap.remove();
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getClientRects()[0];
    const cap = capHeight(node.parentElement);
    return { y: baseline - cap / 2, cap, rect };
  };
  const textNodes = (root) => {
    const list = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.textContent.trim() && visible(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    while (walker.nextNode()) list.push(walker.currentNode);
    return list;
  };
  const name = (el) => {
    const cls = typeof el.className === "string" ? el.className.split(" ").find((c) => c.startsWith("rgl-")) : el.tagName.toLowerCase();
    return `${cls ?? el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 24)}"`;
  };
  const record = (kind, el, off) => out.push({ kind, what: name(el), off: Math.round(off * 10) / 10, ok: Math.abs(off) <= tolerance });

  // 1. Icons beside text: each icon against the text run that shares its row (the topmost when it spans several lines).
  const iconRoots =
    ".rgl-button, .rgl-tag, .rgl-inputmsg, .rgl-textfield__box, .rgl-notice, .rgl-toast, .rgl-dcard__kind, .rgl-dcard__publisher, .rgl-facet__option, .rgl-confirm__heading, .rgl-discover__filterbtn, .rgl-loader";
  const icons =
    "svg, .rgl-spinner, .rgl-loader__spinner, .rgl-avatar, input[type=checkbox], .rgl-icon-button, .rgl-tag__remove, .rgl-toast__action, .rgl-toast__icon, .rgl-confirm__icon, .rgl-discover__badge";
  for (const root of document.querySelectorAll(iconRoots)) {
    if (!visible(root)) continue;
    const texts = textNodes(root)
      .filter((t) => !t.parentElement.closest(icons))
      .map(textMiddle)
      .filter((t) => t.rect);
    if (!texts.length) continue;
    for (const icon of root.querySelectorAll(icons)) {
      if (!visible(icon) || (icon.tagName === "svg" && icon.parentElement.closest(icons))) continue;
      const r = icon.getBoundingClientRect();
      // Notices and toasts centre their icon and close button on the whole text block (title and message): v0.8.
      if (root.matches(".rgl-notice, .rgl-toast")) {
        const first = texts.reduce((a, b) => (b.rect.top < a.rect.top ? b : a));
        const last = texts.reduce((a, b) => (b.rect.bottom > a.rect.bottom ? b : a));
        const middle = (first.y - first.cap / 2 + last.y + last.cap / 2) / 2;
        const iconText = icon.matches(".rgl-toast__action") ? textNodes(icon).map(textMiddle)[0] : null;
        record("icon vs text block", icon, (iconText ? iconText.y : r.top + r.height / 2) - middle);
        continue;
      }
      const row = texts.filter((t) => t.rect.bottom > r.top && t.rect.top < r.bottom).sort((a, b) => a.rect.top - b.rect.top)[0];
      if (!row) continue;
      const iconText = icon.matches(".rgl-toast__action, .rgl-discover__badge") ? textNodes(icon).map(textMiddle)[0] : null;
      record("icon vs text", icon, (iconText ? iconText.y : r.top + r.height / 2) - row.y);
    }
  }

  // 2. Labels centred in their box (pills, buttons, badges, avatars).
  for (const box of document.querySelectorAll(".rgl-button, .rgl-tag, .rgl-avatar, .rgl-dcard__kind, .rgl-discover__badge, .rgl-toast__action")) {
    if (!visible(box)) continue;
    const t = textNodes(box).filter((n) => !n.parentElement.closest(".rgl-visually-hidden"))[0];
    if (!t) continue;
    const r = box.getBoundingClientRect();
    const m = textMiddle(t);
    record("label vs box (vertical)", box, m.y - (r.top + r.height / 2));
    if (box.matches(".rgl-avatar")) record("label vs box (horizontal)", box, m.rect.left + m.rect.width / 2 - (r.left + r.width / 2));
  }

  // 3. Overlapping avatars must not cover a neighbour's initials.
  for (const group of document.querySelectorAll(".rgl-avatars")) {
    const items = [...group.children];
    for (let i = 0; i < items.length - 1; i++) {
      const a = items[i].getBoundingClientRect();
      const b = items[i + 1].getBoundingClientRect();
      const ta = textNodes(items[i])[0];
      const tb = textNodes(items[i + 1])[0];
      if (!ta || !tb) continue;
      const za = Number(getComputedStyle(items[i]).zIndex) || 0;
      const zb = Number(getComputedStyle(items[i + 1]).zIndex) || 0;
      // Whichever is underneath loses the overlapped strip plus the ring.
      const ring = 2;
      const covered = zb >= za ? b.left - ring : a.right + ring;
      const victim = zb >= za ? textMiddle(ta).rect : textMiddle(tb).rect;
      const clearance = zb >= za ? covered - victim.right : victim.left - covered;
      out.push({ kind: "avatar overlap clearance", what: name(items[zb >= za ? i : i + 1]), off: Math.round(clearance * 10) / 10, ok: clearance >= 1 });
    }
  }

  // 4. Controls side by side in one row share a height.
  const controls = ".rgl-button, .rgl-tag, .rgl-icon-button, .rgl-search__box, select";
  const rows = new Map();
  for (const el of document.querySelectorAll(controls)) {
    if (!visible(el) || el.parentElement.closest(controls)) continue;
    const parent = el.closest("li")?.parentElement ?? el.parentElement;
    if (!rows.has(parent)) rows.set(parent, []);
    rows.get(parent).push(el);
  }
  for (const [, els] of rows) {
    const groups = new Map();
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const key = `${Math.round(r.top + r.height / 2)}|${el.matches(".rgl-tag") ? "tag" + (el.className.includes("--sm") ? "sm" : "") : "ctl"}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r.height);
    }
    for (const [key, hs] of groups) {
      if (hs.length < 2) continue;
      const spread = Math.max(...hs) - Math.min(...hs);
      out.push({
        kind: "row heights",
        what: `${key.split("|")[1]} row of ${hs.length} (${hs.map((h) => h.toFixed(1)).join(", ")})`,
        off: spread,
        ok: spread <= 0.5,
      });
    }
  }
  return out;
}

const browser = await chromium.launch();
let failures = 0;
let total = 0;
for (const story of stories) {
  for (const vp of viewports) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    await page.goto(`${base}/iframe.html?id=${story.id}&viewMode=story`);
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.fonts.ready);
    const results = await page.evaluate(measure, tolerance);
    const bad = results.filter((r) => !r.ok);
    total += results.length;
    failures += bad.length;
    console.log(
      `${bad.length ? "FAIL" : "ok  "} ${story.id} [${vp.name}] ${results.length} checks${bad.map((b) => `\n     ${b.kind}: ${b.what} off by ${b.off}px`).join("")}`,
    );
    await page.close();
  }
}
await browser.close();
console.log(`${total} measurements, ${failures} out of tolerance (${tolerance}px)`);
process.exit(failures ? 1 : 0);
