// @vitest-environment node
// Interface languages: every maintained pack translates every English string with the same placeholders, and no new
// English text is written straight into a component. A string a person reads goes in messages.ts and through `t()`.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { translate } from "./core";
import { formatMessage, inSentence, listParts, placeholdersOf } from "./format";
import { matchLanguage } from "./I18n";
import { en, type MessageKey } from "./messages";
import ar from "./packs/ar";
import de from "./packs/de";
import es from "./packs/es";
import fr from "./packs/fr";
import hi from "./packs/hi";
import ja from "./packs/ja";
import pt from "./packs/pt";
import zh from "./packs/zh";

const PACKS = { de, fr, es, pt, zh, ja, ar, hi };
const KEYS = Object.keys(en) as MessageKey[];

describe("maintained packs", () => {
  for (const [code, pack] of Object.entries(PACKS)) {
    it(`${code} translates every string, and nothing else`, () => {
      expect(KEYS.filter((k) => !pack[k]?.trim())).toEqual([]);
      expect(Object.keys(pack).filter((k) => !(k in en))).toEqual([]);
    });

    it(`${code} keeps every placeholder`, () => {
      const wrong = KEYS.filter((k) => pack[k] !== undefined && placeholdersOf(pack[k]).join() !== placeholdersOf(en[k]).join());
      expect(wrong.map((k) => `${k}: ${pack[k]}`)).toEqual([]);
    });

    it(`${code} keeps plural forms well formed`, () => {
      // Every plural keeps an "other" form, so a number the rules don't name still reads.
      const broken = KEYS.filter((k) => /\{\w+, plural,/.test(pack[k] ?? "") && !/other \{/.test(pack[k] ?? ""));
      expect(broken).toEqual([]);
    });
  }

  it("ar gives every plural the forms Arabic counts with", () => {
    // Arabic has its own words for one, two, 3 to 10 and 11 to 99: a plural with only "one" and "other" reads wrong.
    const short = KEYS.filter(
      (k) => /\{\w+, plural,/.test(ar[k] ?? "") && !["one {", "two {", "few {", "many {", "other {"].every((form) => ar[k]!.includes(form)),
    );
    expect(short).toEqual([]);
  });

  it("fr keeps its spacing: a no-break space before ? ! : ; and inside « », and the typographic apostrophe", () => {
    const wrong = KEYS.filter((k) => /\S [?!:;](\s|$)|« | »|\p{L}'\p{L}/u.test(fr[k] ?? ""));
    expect(wrong.map((k) => `${k}: ${fr[k]}`)).toEqual([]);
  });

  it("writes each language in its own script", () => {
    // A pack pasted over another, or left in English, fails here: most strings must use the language's letters.
    const scripts = {
      zh: /\p{Script=Han}/u,
      ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
      ar: /\p{Script=Arabic}/u,
      hi: /\p{Script=Devanagari}/u,
    };
    for (const [code, letters] of Object.entries(scripts)) {
      const pack = PACKS[code as keyof typeof scripts];
      const own = KEYS.filter((k) => letters.test(pack[k] ?? "")).length;
      expect(own / KEYS.length, code).toBeGreaterThan(0.95);
    }
  });
});

describe("formatMessage", () => {
  it("fills placeholders and picks plural forms by the language's rules", () => {
    expect(formatMessage("{n, plural, one {# layer} other {# layers}}", { n: 1 }, "en")).toBe("1 layer");
    expect(formatMessage("{n, plural, one {# layer} other {# layers}}", { n: 1200 }, "en")).toBe("1,200 layers");
    expect(formatMessage("{n, plural, one {# couche} other {# couches}}", { n: 0 }, "fr")).toBe("0 couche");
    expect(formatMessage("{n, plural, =0 {None} other {#}}", { n: 0 }, "en")).toBe("None");
    expect(formatMessage("Hello {name}", {}, "en")).toBe("Hello {name}");
  });

  it("puts names into sentences: lower case, except in German", () => {
    expect(formatMessage("Close {name, lower}", { name: "Legend" }, "en")).toBe("Close legend");
    expect(formatMessage("{name, lower} schließen", { name: "Legende" }, "de")).toBe("Legende schließen");
    expect(inSentence("Layers", "fr")).toBe("layers");
  });

  it("lists names in the language's own words", () => {
    expect(
      listParts(["A", "B", "C"], "fr")
        .map((p) => p.value)
        .join(""),
    ).toBe("A, B et C");
  });
});

describe("translate", () => {
  it("falls back to English for a missing string", () => {
    expect(translate("ui.close", undefined, {}, "it")).toBe("Close");
    expect(translate("ui.close", undefined, { "ui.close": "Chiudi" }, "it")).toBe("Chiudi");
  });

  it("matches a wanted language to the nearest one on offer", () => {
    expect(matchLanguage("de-CH", ["en", "de", "fr"])).toBe("de");
    expect(matchLanguage("pt-BR", ["en", "de"])).toBeUndefined();
    expect(matchLanguage("pt-BR", ["en", "pt"])).toBe("pt");
    expect(matchLanguage("zh-Hans-CN", ["en", "zh", "ja"])).toBe("zh");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// No new hard-coded interface text. Reads the components and fails on English in a text attribute, in an option's
// label, or between JSX tags. Text that is not interface text (a sample in a story, a file format's name) can stay with
// an `i18n: <reason>` comment on the line above or the same line.

const root = resolve(import.meta.dirname, "../..");
const CHECKED = [
  "src/ui",
  "src/layout",
  "src/discovery",
  "src/data",
  "src/components",
  "src/tools",
  "src/templates",
  "src/places",
  "src/auth",
  "src/webmap",
  "src/portal",
  "src/context",
];
// Screens still in English, to translate in a later release. Keep this empty where you can.
const NOT_YET = new Set<string>([]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx$/.test(e.name) && !/\.(test|stories)\.tsx$/.test(e.name) ? [p] : [];
  });
}

const ATTR =
  /\b(label|heading|placeholder|title|aria-label|backLabel|detailTitle|confirmLabel|saveLabel|busyLabel|successLabel|startLabel|endLabel|bottomLabel|message|hint)="([^"]*[A-Za-z]{2}[^"]*)"/g;
const OPTION = /\b(label|heading|title|placeholder|group):\s*"([^"]*[A-Za-z]{2}[^"]*)"/g;
const INLINE_TEXT = />([A-Z][a-z][^<>{}]*)</g;
const LINE_TEXT = /^\s*([A-Z][a-z][^<>{}=;()`"]*[a-z.!?…:)])\s*$/;
// Text that runs into an expression: "Members{count}" or "From this view.{" "}".
const TEXT_BEFORE_EXPR = /^\s*([A-Z][a-z][^<>{}=;()`"]*[a-z.!?…:)])\{/;

/** The English strings written straight into one file, with their line numbers. */
function hardCoded(source: string): string[] {
  const lines = source.split("\n");
  const found: string[] = [];
  lines.forEach((line, i) => {
    if (/i18n:/.test(line) || /i18n:/.test(lines[i - 1] ?? "")) return;
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*") || trimmed.startsWith("import ")) return;
    const text = (s: string) => !/^[a-z]+(\.[A-Za-z0-9_]+)+$/.test(s) && /[A-Z]|\s/.test(s);
    for (const m of line.matchAll(ATTR)) if (text(m[2]!)) found.push(`${i + 1}: ${m[2]}`);
    for (const m of line.matchAll(OPTION)) if (text(m[2]!)) found.push(`${i + 1}: ${m[2]}`);
    for (const m of line.matchAll(INLINE_TEXT)) found.push(`${i + 1}: ${m[1]}`);
    const own = LINE_TEXT.exec(line);
    if (own && (lines[i - 1] ?? "").trimEnd().endsWith(">")) found.push(`${i + 1}: ${own[1]}`);
    const before = TEXT_BEFORE_EXPR.exec(line);
    if (before && (lines[i - 1] ?? "").trimEnd().endsWith(">")) found.push(`${i + 1}: ${before[1]}`);
  });
  return found;
}

describe("interface text", () => {
  it("goes through t(), not straight into components", () => {
    const offenders: Record<string, string[]> = {};
    for (const dir of CHECKED)
      for (const file of files(join(root, dir))) {
        const rel = relative(root, file).replace(/\\/g, "/");
        if (NOT_YET.has(rel)) continue;
        const found = hardCoded(readFileSync(file, "utf8"));
        if (found.length) offenders[rel] = found;
      }
    expect(offenders).toEqual({});
  });

  it("catches text written straight in", () => {
    expect(hardCoded('<Button label="Save map" />')).toEqual(["1: Save map"]);
    expect(hardCoded('options={[{ value: "a", label: "All values" }]}')).toEqual(["1: All values"]);
    expect(hardCoded("<p>No layers yet.</p>")).toEqual(["1: No layers yet."]);
    expect(hardCoded("<p>\n  No layers yet.\n</p>")).toEqual(["2: No layers yet."]);
    expect(hardCoded("<h2>\n  Members{n ? <span>({n})</span> : null}\n</h2>")).toEqual(["2: Members"]);
    expect(hardCoded('<Button label={t("form.save")} />')).toEqual([]);
  });
});
