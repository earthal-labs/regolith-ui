import { Fragment, type ReactElement, type ReactNode } from "react";
import { safeHref } from "../catalog/url";
import { useT } from "../i18n/I18n";

/*
 * A small Markdown renderer for catalog text (STAC descriptions are CommonMark). It builds React elements directly and
 * never parses HTML: a tag someone types shows as text, links go through safeHref, and nothing becomes markup that the
 * text didn't ask for in Markdown. Supported: headings, paragraphs, line breaks, bold, italics, strikethrough, inline
 * code, code blocks, links and bare web addresses, bulleted and numbered lists (one level), quotes, rules and tables.
 */

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "para"; text: string }
  | { kind: "code"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "rule" }
  | { kind: "list"; ordered: boolean; start: number; items: string[] }
  | { kind: "table"; align: ("left" | "center" | "right" | undefined)[]; head: string[]; rows: string[][] };

const LIST_ITEM = /^\s{0,3}([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

function cells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (s[i] === "|") {
      out.push(cur.trim());
      cur = "";
    } else cur += s[i];
  }
  out.push(cur.trim());
  return out;
}

/** Splits Markdown into blocks. Exported for tests. */
export function markdownBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const blank = (l: string | undefined) => l === undefined || !l.trim();
  while (i < lines.length) {
    const line = lines[i]!;
    if (blank(line)) {
      i++;
      continue;
    }
    const fence = /^\s{0,3}(```|~~~)/.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trimStart().startsWith(fence[1]!)) body.push(lines[i++]!);
      i++;
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }
    const h = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      blocks.push({ kind: "heading", level: h[1]!.length, text: h[2]! });
      i++;
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ kind: "rule" });
      i++;
      continue;
    }
    if (/^\s{0,3}>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i]!)) body.push(lines[i++]!.replace(/^\s{0,3}>\s?/, ""));
      blocks.push({ kind: "quote", text: body.join("\n") });
      continue;
    }
    if (line.includes("|") && TABLE_SEP.test(lines[i + 1] ?? "") && lines[i + 1]!.includes("-")) {
      const head = cells(line);
      const align = cells(lines[i + 1]!).map((c) =>
        c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : undefined,
      );
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && !blank(lines[i]) && lines[i]!.includes("|")) rows.push(cells(lines[i++]!));
      blocks.push({ kind: "table", align, head, rows });
      continue;
    }
    const li = LIST_ITEM.exec(line);
    if (li) {
      const ordered = /\d/.test(li[1]!);
      const start = ordered ? parseInt(li[1]!, 10) : 1;
      const items: string[] = [];
      while (i < lines.length) {
        const m = LIST_ITEM.exec(lines[i]!);
        if (m && /\d/.test(m[1]!) === ordered) {
          items.push(m[2]!);
          i++;
        } else if (!blank(lines[i]) && /^\s{2,}\S/.test(lines[i]!) && items.length) {
          items[items.length - 1] += "\n" + lines[i++]!.trim();
        } else break;
      }
      blocks.push({ kind: "list", ordered, start, items });
      continue;
    }
    const body: string[] = [];
    while (
      i < lines.length &&
      !blank(lines[i]) &&
      !/^\s{0,3}(#{1,6}\s|>|```|~~~)/.test(lines[i]!) &&
      !(body.length && LIST_ITEM.test(lines[i]!)) &&
      !(lines[i]!.includes("|") && TABLE_SEP.test(lines[i + 1] ?? ""))
    )
      body.push(lines[i++]!);
    blocks.push({ kind: "para", text: body.join("\n") });
  }
  return blocks;
}

// Inline: code first (its content is literal), then links, then emphasis, then bare addresses and line breaks.
const INLINE =
  /(`+)([\s\S]*?[^`])\1(?!`)|\[([^\]\n]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|(\*\*|__)(?=\S)([\s\S]*?\S)\5|(\*|_)(?=\S)([\s\S]*?\S)\7|~~(?=\S)([\s\S]*?\S)~~|(https?:\/\/[^\s<>"]+)|( {2,}|\\)\n/g;

function inline(text: string, key = "i", links = true): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    // A lone _ inside a word (snake_case) isn't emphasis.
    if (m[7] === "_" && /\w/.test(text[at - 1] ?? "")) continue;
    if (at > last) out.push(unescape(text.slice(last, at)));
    const k = `${key}${n++}`;
    if (m[1]) out.push(<code key={k}>{m[2]!.trim()}</code>);
    else if (m[3]) {
      const href = safeHref(m[4]);
      out.push(
        href ? (
          <a key={k} href={href} target="_blank" rel="noopener noreferrer">
            {inline(m[3], k, false)}
          </a>
        ) : (
          <Fragment key={k}>{inline(m[3], k)}</Fragment>
        ),
      );
    } else if (m[5]) out.push(<strong key={k}>{inline(m[6]!, k, links)}</strong>);
    else if (m[7]) out.push(<em key={k}>{inline(m[8]!, k, links)}</em>);
    else if (m[9]) out.push(<del key={k}>{inline(m[9], k, links)}</del>);
    else if (m[10] && !links) out.push(m[10]);
    else if (m[10]) {
      // A sentence's full stop or a closing bracket after an address isn't part of it.
      const url = m[10].replace(/[.,;:!?)\]]+$/, "");
      out.push(
        <a key={k} href={safeHref(url)} target="_blank" rel="noopener noreferrer">
          {url}
        </a>,
      );
      out.push(m[10].slice(url.length));
    } else out.push(<br key={k} />);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(unescape(text.slice(last)));
  return out;
}

const unescape = (s: string) => s.replace(/\\([\\`*_{}[\]()#+\-.!|~>])/g, "$1");

export interface MarkdownProps {
  /** The Markdown. Rendered as text and safe elements only; HTML in it shows as typed. */
  children: string | undefined;
  /** The heading level a "#" heading becomes, so the text fits under the page's own headings. Default 3. */
  headingBase?: 2 | 3 | 4;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Catalog text written in Markdown, shown safely: see the note at the top of this file for what it supports. */
export function Markdown({ children, headingBase = 3, className }: MarkdownProps): ReactElement {
  const t = useT();
  const blocks = markdownBlocks(children ?? "");
  return (
    <div className={["rgl-markdown", className].filter(Boolean).join(" ")}>
      {blocks.map((b, i) => {
        const k = `b${i}`;
        switch (b.kind) {
          case "heading": {
            const H = `h${Math.min(6, headingBase + b.level - 1)}` as "h3";
            return (
              <H key={k} className={`rgl-markdown__h rgl-markdown__h${b.level}`}>
                {inline(b.text, k)}
              </H>
            );
          }
          case "para":
            return <p key={k}>{inline(b.text, k)}</p>;
          case "code":
            return (
              // Focusable: a long line scrolls sideways, and keyboard users must be able to scroll it too.
              <pre key={k} tabIndex={0}>
                <code>{b.text}</code>
              </pre>
            );
          case "quote":
            return (
              <blockquote key={k}>
                <Markdown headingBase={headingBase}>{b.text}</Markdown>
              </blockquote>
            );
          case "rule":
            return <hr key={k} />;
          case "list": {
            const items = b.items.map((it, j) => <li key={j}>{inline(it, `${k}-${j}`)}</li>);
            return b.ordered ? (
              <ol key={k} start={b.start !== 1 ? b.start : undefined}>
                {items}
              </ol>
            ) : (
              <ul key={k}>{items}</ul>
            );
          }
          case "table":
            return (
              <div key={k} className="rgl-markdown__table" tabIndex={0} role="region" aria-label={t("markdown.table")}>
                <table>
                  <thead>
                    <tr>
                      {b.head.map((c, j) => (
                        <th key={j} scope="col" style={b.align[j] ? { textAlign: b.align[j] } : undefined}>
                          {inline(c, `${k}h${j}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, ri) => (
                      <tr key={ri}>
                        {b.head.map((_, j) => (
                          <td key={j} style={b.align[j] ? { textAlign: b.align[j] } : undefined}>
                            {inline(r[j] ?? "", `${k}r${ri}c${j}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}

/** Markdown as plain text, for cards and search results: the words without the marks. */
export function markdownText(source: string | undefined): string {
  return (source ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/^\s*\|?\s*:?-{3,}.*$/gm, "")
    .replace(/\|/g, " ")
    .replace(/(\*\*|__|~~|`)/g, "")
    .replace(/(^|\s)[*_](\S[^*_]*\S|\S)[*_](?=\s|$|[.,;:!?])/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}
