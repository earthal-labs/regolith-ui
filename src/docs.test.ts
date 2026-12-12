// Every exported component says what it is, and every prop says what it does. The gallery's props tables and editors'
// hover text come from these comments, so a prop without one shows up there as a bare name and type.
//
// Fails on an exported component (a capitalised function, const or class named in src/index.ts) with no /** */ comment
// right above its declaration, and on a top-level member of an exported `...Props` interface with no comment above it.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : [];
  });
}

const files = sources(join(root, "src")).map((path) => ({ path: relative(root, path).replaceAll("\\", "/"), text: readFileSync(path, "utf8") }));

/** Value exports from src/index.ts whose names start with a capital (components), leaving out CONSTANTS. */
function exportedComponents(): string[] {
  const index = readFileSync(join(root, "src/index.ts"), "utf8");
  const names = new Set<string>();
  for (const m of index.matchAll(/export\s*\{([^}]*)\}\s*from\s*"[^"]+"/g)) {
    for (const part of (m[1] ?? "").split(",")) {
      const name = part
        .trim()
        .split(/\s+as\s+/)
        .pop()!;
      if (/^[A-Z]/.test(name) && !/^[A-Z0-9_]+$/.test(name)) names.add(name);
    }
  }
  return [...names].sort();
}

describe("documentation comments", () => {
  it("every exported component has a comment saying what it is", () => {
    const missing: string[] = [];
    for (const name of exportedComponents()) {
      const decl = new RegExp(`(/\\*\\*(?:(?!\\*/)[\\s\\S])*\\*/\\s*)?export (?:const|function|class) ${name}\\b`);
      const hit = files.map((f) => ({ f, m: f.text.match(decl) })).find((x) => x.m);
      if (hit && !hit.m![1]) missing.push(`${name} (${hit.f.path})`);
    }
    expect(missing, "Add a /** one-line summary */ above each of these").toEqual([]);
  });

  it("every prop of an exported component has a comment saying what it does", () => {
    const missing: string[] = [];
    for (const { path, text } of files) {
      for (const m of text.matchAll(/export interface (\w+Props)\b[^{]*\{\n([\s\S]*?)\n\}/g)) {
        let depth = 0;
        let prev = "";
        for (const line of (m[2] ?? "").split("\n")) {
          const s = line.trim();
          const prop = depth === 0 ? s.match(/^"?([\w-]+)"?\??:/) : null;
          if (prop && !prev.endsWith("*/")) missing.push(`${path} ${m[1]}.${prop[1]}`);
          depth += (line.match(/[{(]/g)?.length ?? 0) - (line.match(/[})]/g)?.length ?? 0);
          if (s) prev = s;
        }
      }
    }
    expect(missing, "Add a /** comment */ above each of these props").toEqual([]);
  });
});
