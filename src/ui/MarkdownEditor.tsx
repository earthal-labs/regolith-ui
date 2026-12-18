import { Bold, Code, Heading2, Heading3, Italic, Link, List, ListOrdered, Minus, Quote, Strikethrough, Table } from "lucide-react";
import { useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { IconButton } from "./Button";
import { Markdown } from "./Markdown";
import { SegmentedControl } from "./SegmentedControl";
import { useT } from "../i18n/I18n";

export interface MarkdownEditorProps {
  /** Visible label. */
  label: string;
  /** Keep the label for screen readers only (a section heading already says it). */
  hideLabel?: boolean;
  /** The Markdown text. */
  value: string;
  /** Called with the new text on every edit. */
  onChange: (value: string) => void;
  /** Help text under the label. */
  hint?: ReactNode;
  /** Hint text in the empty box. */
  placeholder?: string;
  /** Visible rows of the text box. Default 12. */
  rows?: number;
  /** Most characters allowed. */
  maxLength?: number;
  /** Heading level of a "#" heading in the preview. Default 3. */
  headingBase?: 2 | 3 | 4;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

type Edit = { text: string; start: number; end: number };

/** Wrap the selection in marks (bold, italics), or take them off when it already has them. */
function wrap(v: string, a: number, b: number, mark: string, placeholder: string): Edit {
  const sel = v.slice(a, b);
  if (v.slice(a - mark.length, a) === mark && v.slice(b, b + mark.length) === mark)
    return { text: v.slice(0, a - mark.length) + sel + v.slice(b + mark.length), start: a - mark.length, end: b - mark.length };
  const inner = sel || placeholder;
  return { text: v.slice(0, a) + mark + inner + mark + v.slice(b), start: a + mark.length, end: a + mark.length + inner.length };
}

/** Put a prefix on every line the selection touches (headings, lists, quotes), or take it off when all have it. */
function prefixLines(v: string, a: number, b: number, prefix: (i: number) => string, strip: RegExp): Edit {
  const lineStart = v.lastIndexOf("\n", a - 1) + 1;
  const nl = v.indexOf("\n", b);
  const lineEnd = nl === -1 ? v.length : nl;
  const lines = v.slice(lineStart, lineEnd).split("\n");
  const numbered = /^\d/.test(prefix(0));
  const all = lines.every((l) => {
    const m = l.match(strip);
    return !!m && (numbered || m[0] === prefix(0));
  });
  const next = lines.map((l, i) => (all ? l.replace(strip, "") : prefix(i) + l.replace(strip, ""))).join("\n");
  return { text: v.slice(0, lineStart) + next + v.slice(lineEnd), start: lineStart, end: lineStart + next.length };
}

/** Insert a block on its own lines, with blank lines around it. */
function block(v: string, a: number, b: number, body: string, select: [number, number]): Edit {
  const before = v.slice(0, a);
  const pre = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const after = v.slice(b);
  const post = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const at = a + pre.length;
  return { text: before + pre + body + post + after, start: at + select[0], end: at + select[1] };
}

// i18n: Markdown source; the selection offsets below depend on this exact text.
const TABLE = "| Column | Column |\n| --- | --- |\n| Text | Text |";
const HEADING = /^#{1,6}\s+/;

/**
 * A text box for Markdown with a tool bar (bold, italics, headings, lists, quote, code, link, table, rule) and a preview
 * of how it will read. Ctrl or Cmd with B, I or K are shortcuts. The text stays plain Markdown, which is what catalog
 * descriptions are, and the preview (like everywhere else) shows it without ever turning HTML into markup.
 */
export function MarkdownEditor({
  label,
  hideLabel,
  value,
  onChange,
  hint,
  placeholder,
  rows = 12,
  maxLength,
  headingBase = 3,
  className,
}: MarkdownEditorProps): ReactElement {
  const t = useT();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<"write" | "preview">("write");

  const apply = (make: (v: string, a: number, b: number) => Edit) => {
    const el = area.current;
    if (!el) return;
    const { text, start, end } = make(value, el.selectionStart, el.selectionEnd);
    onChange(maxLength ? text.slice(0, maxLength) : text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, end);
    });
  };
  const tools: { label: string; key?: string; icon: ReactNode; run: (v: string, a: number, b: number) => Edit; gap?: boolean }[] = [
    { label: t("ui.markdown.heading"), icon: <Heading2 size={16} />, run: (v, a, b) => prefixLines(v, a, b, () => "## ", HEADING) },
    { label: t("ui.markdown.subheading"), icon: <Heading3 size={16} />, run: (v, a, b) => prefixLines(v, a, b, () => "### ", HEADING) },
    { label: t("ui.markdown.bold"), key: "b", icon: <Bold size={16} />, run: (v, a, b) => wrap(v, a, b, "**", t("ui.markdown.boldText")), gap: true },
    { label: t("ui.markdown.italic"), key: "i", icon: <Italic size={16} />, run: (v, a, b) => wrap(v, a, b, "_", t("ui.markdown.italicText")) },
    { label: t("ui.markdown.strikethrough"), icon: <Strikethrough size={16} />, run: (v, a, b) => wrap(v, a, b, "~~", "text") },
    { label: t("embed.codeShort"), icon: <Code size={16} />, run: (v, a, b) => wrap(v, a, b, "`", "code") },
    {
      label: t("share.link"),
      key: "k",
      icon: <Link size={16} />,
      run: (v, a, b) => {
        const text = v.slice(a, b) || t("ui.markdown.linkText");
        const ins = `[${text}](https://)`;
        return { text: v.slice(0, a) + ins + v.slice(b), start: a + text.length + 3, end: a + text.length + 11 };
      },
    },
    {
      label: t("ui.markdown.bulletedList"),
      icon: <List size={16} className="rgl-mirror" />,
      run: (v, a, b) => prefixLines(v, a, b, () => "- ", /^\s*[-*+]\s+/),
      gap: true,
    },
    { label: t("ui.markdown.numberedList"), icon: <ListOrdered size={16} />, run: (v, a, b) => prefixLines(v, a, b, (i) => `${i + 1}. `, /^\s*\d+[.)]\s+/) },
    { label: t("ui.markdown.quote"), icon: <Quote size={16} />, run: (v, a, b) => prefixLines(v, a, b, () => "> ", /^\s*>\s?/) },
    { label: t("markdown.table"), icon: <Table size={16} />, run: (v, a, b) => block(v, a, b, TABLE, [2, 8]), gap: true },
    { label: t("ui.markdown.divider"), icon: <Minus size={16} />, run: (v, a, b) => block(v, a, b, "---", [3, 3]) },
  ];

  return (
    <div className={["rgl-mdedit", className].filter(Boolean).join(" ")}>
      <div className="rgl-mdedit__head">
        <label className={hideLabel ? "rgl-visually-hidden" : "rgl-textfield__label"} htmlFor={`${id}-text`} id={`${id}-label`}>
          {label}
        </label>
        <SegmentedControl
          label={t("ui.markdown.writeOrPreview", { label })}
          hideLabel
          options={[
            { value: "write", label: t("ui.markdown.write") },
            { value: "preview", label: t("embed.preview") },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>
      {hint ? (
        <span className="rgl-textfield__hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      {mode === "write" ? (
        <div className="rgl-mdedit__box">
          <div className="rgl-mdedit__tools" role="toolbar" aria-label={t("ui.markdown.format", { label })} aria-controls={`${id}-text`}>
            {tools.map((tool) => (
              <span key={tool.label} className={tool.gap ? "rgl-mdedit__tool rgl-mdedit__tool--gap" : "rgl-mdedit__tool"}>
                <IconButton
                  label={tool.label}
                  icon={<span aria-hidden="true">{tool.icon}</span>}
                  title={tool.key ? t("ui.markdown.ctrl", { label: tool.label, key: tool.key.toUpperCase() }) : tool.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => apply(tool.run)}
                />
              </span>
            ))}
          </div>
          <textarea
            ref={area}
            id={`${id}-text`}
            className="rgl-mdedit__text"
            value={value}
            rows={rows}
            maxLength={maxLength}
            placeholder={placeholder}
            aria-describedby={hint ? `${id}-hint` : undefined}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
              const t = tools.find((x) => x.key === e.key.toLowerCase());
              if (!t) return;
              e.preventDefault();
              apply(t.run);
            }}
          />
        </div>
      ) : (
        <div className="rgl-mdedit__preview" aria-labelledby={`${id}-label`} role="region">
          {value.trim() ? <Markdown headingBase={headingBase}>{value}</Markdown> : <p className="rgl-muted">{t("ui.markdown.nothingToPreviewYet")}</p>}
        </div>
      )}
    </div>
  );
}
