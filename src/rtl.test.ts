// The layout mirrors for right-to-left languages (Arabic) because the stylesheets say "start" and "end", not "left"
// and "right". This test reads every stylesheet and fails on a physical side:
//
// - `margin-left`, `padding-right`, `border-left...`, `left:`, `right:`, `text-align: left`, `float: right`, and
// - a four-value `margin`, `padding` or `inset` whose right and left values differ.
//
// The fix is the logical property (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `text-align: start`).
// A side that really is physical (centring with `left: 50%`, a corner of the map) stays with an `rtl: <reason>`
// comment on the line above or the same line.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const DIRS = ["src/styles", "src/themes"];

const PHYSICAL = /^\s*(?:(?:margin|padding|border)-(?:left|right)(?:-[a-z]+)*|left|right)\s*:|^\s*text-align:\s*(?:left|right)\b|^\s*float:\s*(?:left|right)\b/;
const FOUR_VALUES = /^\s*(margin|padding|inset):\s*(.+?);/;

/** Split a shorthand's value on the spaces outside brackets: `0 calc(1rem + 2px) 0 auto` has four parts. */
function parts(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of value) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === " " && depth === 0) {
      if (current) out.push(current);
      current = "";
    } else current += ch;
  }
  if (current) out.push(current);
  return out;
}

/** Physical sides in a stylesheet, as `line: text`. */
export function physicalSides(css: string): string[] {
  const lines = css.split("\n");
  const found: string[] = [];
  lines.forEach((line, i) => {
    if (/rtl:/.test(line) || /rtl:/.test(lines[i - 1] ?? "")) return;
    const four = FOUR_VALUES.exec(line);
    const values = four ? parts(four[2]!) : [];
    if (PHYSICAL.test(line) || (values.length === 4 && values[1] !== values[3])) found.push(`${i + 1}: ${line.trim()}`);
  });
  return found;
}

describe("stylesheets mirror for right-to-left languages", () => {
  it("finds physical sides, and leaves logical and marked ones alone", () => {
    expect(physicalSides(".a {\n  margin-left: 1rem;\n}")).toEqual(["2: margin-left: 1rem;"]);
    expect(physicalSides(".a {\n  border-right-color: red;\n  text-align: right;\n  right: 0;\n}")).toHaveLength(3);
    expect(physicalSides(".a {\n  padding: 0 0.5rem 0 calc(1rem + 2px);\n}")).toHaveLength(1);
    expect(physicalSides(".a {\n  padding: 0 1rem 0.5rem 1rem;\n  margin-inline-start: 1rem;\n  text-align: start;\n  inset-inline: auto 0;\n}")).toEqual([]);
    expect(physicalSides(".a {\n  /* rtl: centred either way. */\n  left: 50%;\n}")).toEqual([]);
  });

  for (const dir of DIRS) {
    for (const file of readdirSync(join(root, dir)).filter((f) => f.endsWith(".css"))) {
      it(`${dir}/${file} names no physical side`, () => {
        expect(physicalSides(readFileSync(join(root, dir, file), "utf8"))).toEqual([]);
      });
    }
  }
});
