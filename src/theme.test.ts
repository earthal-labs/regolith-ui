import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { accentTheme, THEME_TOKENS, themeCss, themeStyle } from "./theme";

const read = (path: string) => readFileSync(resolve(import.meta.dirname, path), "utf8");
const tokensCss = read("styles/tokens.css");
const rootBlock = tokensCss.slice(tokensCss.indexOf(":root {"), tokensCss.lastIndexOf("}"));
const declared = new Set([...rootBlock.matchAll(/^\s*(--rgl-[a-z0-9-]+)\s*:/gm)].map((m) => m[1]!));
const optional = new Set([...rootBlock.matchAll(/^\s*\*\s+(--rgl-[a-z0-9-]+)\s/gm)].map((m) => m[1]!));
const known = new Set<string>(Object.values(THEME_TOKENS));
const themeFiles = readdirSync(resolve(import.meta.dirname, "themes")).filter((f) => f.endsWith(".css"));

describe("theme tokens", () => {
  it("names every token tokens.css declares or documents, and no others", () => {
    expect([...declared, ...optional].filter((t) => !known.has(t))).toEqual([]);
    expect([...known].filter((t) => !declared.has(t) && !optional.has(t))).toEqual([]);
  });

  it("leaves the optional tokens unset, so they follow the tokens they fall back to inside a theme", () => {
    expect([...optional].filter((t) => declared.has(t))).toEqual([]);
    // Each one is only ever read with a fallback.
    const styles = readdirSync(resolve(import.meta.dirname, "styles")).map((f) => read(`styles/${f}`));
    for (const t of optional) for (const css of styles) expect(css).not.toMatch(new RegExp(`var\\(${t}\\)`));
  });

  it.each(themeFiles)("%s sets only known tokens and a few plain properties on its one class", (file) => {
    const css = read(`themes/${file}`).replace(/\/\*[\s\S]*?\*\//g, "");
    const name = file.replace(/\.css$/, "");
    expect([...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim())).toEqual([`.rgl-theme-${name}`]);
    const props = [...css.matchAll(/(?:^|;|\{)\s*([a-z-]+)\s*:/g)].map((m) => m[1]!);
    const unknown = props.filter((p) => (p.startsWith("--") ? !known.has(p) : !["color-scheme", "background", "background-repeat", "color"].includes(p)));
    expect(unknown).toEqual([]);
  });
});

describe("themeStyle and themeCss", () => {
  it("map theme keys to custom properties and skip empty values", () => {
    expect(themeStyle({ accent: "#7c3aed", radius: " 12px ", font: "" })).toEqual({ "--rgl-accent": "#7c3aed", "--rgl-radius": "12px" });
  });
  it("write a rule for a selector and drop characters that would break out of it", () => {
    expect(themeCss({ accent: "#7c3aed;} </style>{x:y" }, ".site")).toBe(".site {\n  --rgl-accent: #7c3aed /stylex:y;\n}\n");
    expect(themeCss({ radius: "0" })).toBe(":root {\n  --rgl-radius: 0;\n}\n");
  });
  it("derive readable accent tokens from one colour", () => {
    const theme = accentTheme("#ffd400");
    expect(theme.accent).not.toBe("#ffd400");
    expect(theme.accentText).toBe("#ffffff");
    expect(theme.heroBg).toMatch(/gradient/);
    expect(accentTheme("not a colour")).toEqual({});
  });
});
