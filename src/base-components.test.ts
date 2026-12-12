// The library's promise is that its own compound components, templates and gallery examples are built from its base
// components, never from hand-made copies of them. This test reads every source file and fails on:
//
// - a raw <button>, <select>, <textarea> or <input> outside the base components (src/ui, src/layout), and
// - a base component's class name (`rgl-button`, `rgl-textfield__box`, ...) written anywhere but in the component that
//   owns it.
//
// The fix is to use the component (Button, IconButton, Select, TextField, Checkbox, RadioGroup, Chip, Card, PanelBox,
// Pagination, ...), or to add what it is missing to it. A rare element that is plumbing rather than a control (a hidden
// submit button) can stay with a `base-components: <reason>` comment on the line above or the same line.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");

/** Base component class blocks and the files allowed to write them. */
const OWNERS: Record<string, string[]> = {
  button: ["src/ui/Button.tsx", "src/ui/CopyButton.tsx"],
  "icon-button": ["src/ui/Button.tsx", "src/ui/Dropdown.tsx"],
  actionbtn: ["src/ui/ActionButton.tsx"],
  linkbutton: [],
  textfield: ["src/ui/TextField.tsx", "src/ui/Select.tsx", "src/ui/ColorInput.tsx", "src/ui/MarkdownEditor.tsx"],
  inputmsg: ["src/ui/TextField.tsx"],
  field: [],
  textarea: [],
  selectfield: [],
  colorswatch: ["src/ui/ColorInput.tsx"],
  check: ["src/ui/Choice.tsx"],
  choice: ["src/ui/Choice.tsx"],
  radiogroup: ["src/ui/Choice.tsx"],
  swatches: ["src/ui/SwatchPicker.tsx"],
  slider: ["src/ui/Slider.tsx"],
  search: ["src/ui/SearchBox.tsx"],
  switch: ["src/ui/Switch.tsx"],
  segmented: ["src/ui/SegmentedControl.tsx"],
  tag: ["src/ui/Chip.tsx"],
  chip: [],
  chips: [],
  card: ["src/ui/Card.tsx"],
  avatar: ["src/ui/Avatar.tsx"],
  panel: ["src/layout/Panel.tsx", "src/layout/ActionBar.tsx"],
  pager: [],
  pagination: ["src/ui/Pagination.tsx"],
  tabs: ["src/layout/Tabs.tsx"],
  dialog: ["src/ui/Dialog.tsx", "src/ui/ConfirmDialog.tsx"],
  confirm: ["src/ui/ConfirmDialog.tsx"],
  dropdown: ["src/ui/Dropdown.tsx"],
  menu: ["src/ui/Dropdown.tsx"],
  tooltip: ["src/ui/Tooltip.tsx"],
  notice: ["src/layout/feedback.tsx"],
  loader: ["src/layout/feedback.tsx"],
  spinner: ["src/ui/Spinner.tsx"],
  skeleton: ["src/ui/Skeleton.tsx"],
  empty: ["src/ui/Skeleton.tsx"],
  progress: ["src/ui/ProgressBar.tsx"],
  banner: ["src/ui/Banner.tsx"],
  toast: ["src/ui/Toast.tsx"],
  toasts: ["src/ui/Toast.tsx"],
  stepper: ["src/ui/Stepper.tsx"],
  accordion: ["src/ui/Accordion.tsx"],
  vstack: ["src/ui/Stack.tsx"],
  group: ["src/ui/Stack.tsx"],
  formactions: ["src/ui/FormActions.tsx"],
  formsections: ["src/ui/FormSections.tsx"],
  filedrop: ["src/ui/FileDrop.tsx"],
  mdedit: ["src/ui/MarkdownEditor.tsx"],
  markdown: ["src/ui/Markdown.tsx"],
  rows: ["src/ui/RowList.tsx"],
  expandable: ["src/ui/Expandable.tsx"],
  flow: ["src/ui/Flow.tsx"],
  urls: ["src/data/DataUrls.tsx"],
};

const RAW = /<(button|select|textarea|input)\b/g;
const ALLOW = /base-components: \S/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}

const sources = [...files(join(root, "src")), ...files(join(root, "stories"))].map((p) => ({ path: relative(root, p), text: readFileSync(p, "utf8") }));
const isBase = (path: string) => /^src\/(ui|layout)\//.test(path);

function lineOf(text: string, index: number) {
  return text.slice(0, index).split("\n").length;
}
function allowed(text: string, index: number) {
  const lines = text.split("\n");
  const n = lineOf(text, index);
  return ALLOW.test(lines[n - 1] ?? "") || ALLOW.test(lines[n - 2] ?? "");
}

describe("compound components are built from the base components", () => {
  it("writes no raw form controls outside the base components", () => {
    const found: string[] = [];
    for (const { path, text } of sources) {
      if (isBase(path)) continue;
      for (const m of text.matchAll(RAW)) if (!allowed(text, m.index!)) found.push(`${path}:${lineOf(text, m.index!)} <${m[1]}>`);
    }
    expect(found).toEqual([]);
  });

  it("writes a base component's classes only in that component", () => {
    const found: string[] = [];
    const names = Object.keys(OWNERS).sort((a, b) => b.length - a.length);
    const re = new RegExp(`\\brgl-(${names.join("|")})(?=__|--|["'\`\\s}]|$)`, "g");
    for (const { path, text } of sources) {
      for (const m of text.matchAll(re)) {
        const owners = OWNERS[m[1]!]!;
        if (owners.includes(path) || allowed(text, m.index!)) continue;
        found.push(`${path}:${lineOf(text, m.index!)} rgl-${m[1]}`);
      }
    }
    expect(found).toEqual([]);
  });
});
