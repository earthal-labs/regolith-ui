// The component reference: every component and hook the package exports, in the groups of src/index.ts, with the first
// sentence of its doc comment and the gallery page that shows it. Written twice from the same data: docs/reference.md for
// GitHub (absolute gallery links) and stories/Reference.mdx for the gallery (links that stay inside it).
//
//   pnpm reference          rewrite both files
//   reference.test.mjs      fails when either is out of date
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import prettier from "prettier";

export const GALLERY = "https://earthal-labs.github.io/regolith-ui/gallery/";
export const OUTPUTS = { markdown: "docs/reference.md", mdx: "stories/Reference.mdx" };

function walk(dir, test) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? walk(path, test) : test(e.name) ? [path] : [];
  });
}

/** The sections of src/index.ts, each with its components and hooks in the order they're exported. */
export function exportGroups(root) {
  const lines = readFileSync(join(root, "src/index.ts"), "utf8").split("\n");
  const groups = [];
  let group = null;
  let sub = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("// ---") && lines[i + 1]?.startsWith("// ") && !lines[i + 1].startsWith("// ---")) {
      const [title, ...rest] = lines[i + 1].slice(3).split(":");
      group = { title: title.trim(), summary: rest.join(":").trim(), subs: [] };
      groups.push(group);
      sub = null;
      i += 2;
      continue;
    }
    // A short comment of its own between exports starts a subgroup ("// Buttons", "// Time: sliders and ...").
    const comment = line.match(/^\/\/ ([A-Z][^:]{0,40})(?::.*)?$/);
    if (comment && group) {
      sub = { title: comment[1].trim(), entries: [] };
      group.subs.push(sub);
      continue;
    }
    const m = line.match(/^export \{/) ? collect(lines, i) : null;
    if (!m || !group) continue;
    i = m.end;
    if (!sub) {
      sub = { title: "", entries: [] };
      group.subs.push(sub);
    }
    for (const name of m.names) {
      if (/^use[A-Z]/.test(name) || (/^[A-Z]/.test(name) && !/^[A-Z0-9_]+$/.test(name))) sub.entries.push({ name, from: m.from });
    }
  }
  for (const g of groups) g.subs = g.subs.filter((s) => s.entries.length);
  return groups.filter((g) => g.subs.length);
}

function collect(lines, start) {
  let text = "";
  let end = start;
  for (; end < lines.length; end++) {
    text += lines[end] + "\n";
    if (/\}\s*from\s*"[^"]+";/.test(lines[end])) break;
  }
  const m = text.match(/export\s*\{([^}]*)\}\s*from\s*"([^"]+)"/);
  if (!m) return null;
  const names = m[1]
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith("type "))
    .map((p) => p.split(/\s+as\s+/).pop());
  return { names, from: m[2], end };
}

/** The first sentence of the doc comment right above `name`'s declaration in the module `from` (relative to src). */
export function summaryOf(root, from, name) {
  const base = resolve(root, "src", from);
  const file = [".tsx", ".ts"].map((ext) => base + ext).find(existsSync);
  if (!file) return "";
  const text = readFileSync(file, "utf8");
  const m = text.match(new RegExp(`/\\*\\*((?:(?!\\*/)[\\s\\S])*)\\*/\\s*export (?:const|function|class) ${name}\\b`));
  if (!m) return "";
  const prose = m[1]
    .split("\n")
    .map((l) => l.replace(/^\s*\*\s?/, "").trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  // Up to the first full stop that ends a sentence (not "e.g." or "i.e."), without notes of the version it came in.
  const end = prose.search(/(?<!\be\.g|\bi\.e)\.(\s|$)/);
  const sentence = end > 0 ? prose.slice(0, end + 1) : prose;
  return sentence.replace(/\s*\(v\d+\.\d+(\.\d+)?\)/g, "");
}

/** Storybook's id for a title: "Components/Buttons/CopyButton" -> "components-buttons-copybutton". */
export function storyId(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Storybook's id for a story export: "CopyListStory" -> "copy-list-story". */
export function exportId(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();
}

/**
 * For each name, the gallery page that shows it best: the page named after it, or else the first that uses it, or else
 * the page of a component that uses it (a template that holds the dialog, say), up to three steps away.
 */
export function galleryPages(root, names) {
  const files = walk(join(root, "stories"), (n) => n.endsWith(".stories.tsx"))
    .sort()
    .map((path) => {
      const text = readFileSync(path, "utf8");
      const title = text.match(/title:\s*"([^"]+)"/)?.[1];
      if (!title) return null;
      // A page without autodocs has no Docs entry: link its first story instead.
      const first = /tags:\s*\[[^\]]*"autodocs"/.test(text) ? null : text.match(/^export const (\w+)\s*[:=]/m)?.[1];
      return { title, text, path: relative(root, path), id: `${first ? "story" : "docs"}/${storyId(title)}--${first ? exportId(first) : "docs"}` };
    })
    .filter(Boolean);
  const pages = new Map();
  for (const name of names) {
    const own = files.find((f) => f.title.split("/").pop().replace(/\s+/g, "") === name);
    const uses = files.find((f) => new RegExp(`<${name}\\b|\\b${name}\\(`).test(f.text));
    const page = own ?? uses;
    if (page) pages.set(name, page);
  }
  // Names in no story: follow them into the source files that use them, to an exported component with a page.
  const sources = walk(join(root, "src"), (n) => /\.tsx?$/.test(n) && !/\.test\./.test(n)).map((path) => {
    const text = readFileSync(path, "utf8");
    const declared = [...text.matchAll(/export (?:const|function|class) (\w+)/g)].map((m) => m[1]);
    return { text, declared };
  });
  for (let step = 0; step < 3; step++) {
    for (const name of names) {
      if (pages.has(name)) continue;
      const use = new RegExp(`<${name}\\b|\\b${name}\\(`);
      const jsx = new RegExp(`<${name}\\b`);
      const user = sources
        .flatMap((f) => ((f.declared.includes(name) ? jsx : use).test(f.text) ? f.declared.filter((n) => n !== name) : []))
        .find((n) => pages.has(n));
      if (user) pages.set(name, pages.get(user));
    }
  }
  return pages;
}

/** A Markdown table, for GitHub. `<` outside code spans would start a tag, `|` a new cell. */
function table(entries, pages, link) {
  const safe = (text) =>
    text
      .split("`")
      .map((part, i) => (i % 2 ? part : part.replaceAll("<", "&lt;")))
      .join("`")
      .replaceAll("|", "\\|");
  const rows = entries.map(({ name, summary }) => {
    const page = pages.get(name);
    return `| \`${name}\` | ${safe(summary) || " "} | ${page ? `[${page.title.split("/").pop()}](${link(page.id)})` : " "} |`;
  });
  return ["| Export | What it is | In the gallery |", "| --- | --- | --- |", ...rows].join("\n");
}

/**
 * The same table as JSX, for the gallery: its MDX has no Markdown tables, and links must leave the preview frame
 * (`target="_top"`) to move the gallery itself. Text goes in as string literals, so nothing in it is read as markup.
 */
function jsxTable(entries, pages, link) {
  const inline = (text) =>
    text
      .split("`")
      .map((part, i) => (i % 2 ? `<code>{${JSON.stringify(part)}}</code>` : part ? `{${JSON.stringify(part)}}` : ""))
      .join("");
  const rows = entries.map(({ name, summary }) => {
    const page = pages.get(name);
    const cell = page ? `<a href=${JSON.stringify(link(page.id))} target="_top">${page.title.split("/").pop()}</a>` : "";
    return `    <tr>\n      <td><code>${name}</code></td>\n      <td>${inline(summary)}</td>\n      <td>${cell}</td>\n    </tr>`;
  });
  return [
    "<table>",
    "  <thead>",
    "    <tr>",
    "      <th>Export</th>",
    "      <th>What it is</th>",
    "      <th>In the gallery</th>",
    "    </tr>",
    "  </thead>",
    "  <tbody>",
    ...rows,
    "  </tbody>",
    "</table>",
  ].join("\n");
}

function body(root, link, jsx = false) {
  const groups = exportGroups(root);
  const names = groups.flatMap((g) => g.subs.flatMap((s) => s.entries.map((e) => e.name)));
  const pages = galleryPages(root, names);
  const out = [];
  for (const g of groups) {
    out.push(`## ${g.title}`, "");
    if (g.summary) out.push(`${g.summary[0].toUpperCase()}${g.summary.slice(1).replace(/\.$/, "")}.`, "");
    for (const s of g.subs) {
      if (s.title && s.title !== g.title) out.push(`### ${s.title}`, "");
      const entries = s.entries.map((e) => ({ ...e, summary: summaryOf(root, e.from, e.name) }));
      out.push((jsx ? jsxTable : table)(entries, pages, link), "");
    }
  }
  return { text: out.join("\n"), count: names.length };
}

const INTRO = (count) =>
  `Every component and hook the package exports (${count} in all), in the groups of \`src/index.ts\`, with the first line of its documentation. ` +
  "Each component's own page has its props, what each one does, and live examples. Types and the headless helpers in `/core` are documented in their source.";

/** The two files' contents, formatted the way `pnpm format` leaves them. */
export async function buildReference(root) {
  const config = (await prettier.resolveConfig(join(root, "README.md"))) ?? {};
  const md = body(root, (id) => `${GALLERY}?path=/${id}`);
  const mdx = body(root, (id) => `./index.html?path=/${id}`, true);
  const note = "<!-- Generated by `pnpm reference` from src/index.ts and the doc comments: don't edit by hand. -->";
  const markdown = [note, "", "# Component reference", "", INTRO(md.count), "", md.text].join("\n");
  const gallery = [
    'import { Meta } from "@storybook/addon-docs/blocks";',
    "",
    '<Meta title="Reference" />',
    "",
    "{/* Generated by `pnpm reference` from src/index.ts and the doc comments: don't edit by hand. */}",
    "",
    "# Reference",
    "",
    INTRO(mdx.count),
    "",
    mdx.text,
  ].join("\n");
  return {
    [OUTPUTS.markdown]: await prettier.format(markdown, { ...config, parser: "markdown" }),
    [OUTPUTS.mdx]: await prettier.format(gallery, { ...config, parser: "mdx" }),
  };
}

export const repoRoot = resolve(dirname(new URL(import.meta.url).pathname), "../..");
