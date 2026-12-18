/**
 * The message syntax interface text uses: `{name}` inserts a value, and `{count, plural, one {# layer} other {# layers}}`
 * picks a form by the language's plural rules (`#` is the number, formatted for the language). Forms may also be exact
 * numbers (`=0 {No layers}`). `{name, lower}` puts a name inside a sentence: lower case, except in languages that
 * capitalise nouns (German). Anything else is literal text. A small subset of ICU MessageFormat, so translators and
 * translation tools already know it.
 */
export type MessageValues = Record<string, string | number | undefined | null>;

/** Finds the `}` that closes the `{` at `open`, counting nested braces. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

function plural(body: string, value: number, locale: string, numberText: string): string {
  const forms = new Map<string, string>();
  let i = 0;
  while (i < body.length) {
    const open = body.indexOf("{", i);
    if (open < 0) break;
    const name = body.slice(i, open).trim();
    const end = closing(body, open);
    if (end < 0) break;
    forms.set(name, body.slice(open + 1, end));
    i = end + 1;
  }
  let category: string;
  try {
    category = new Intl.PluralRules(locale).select(value);
  } catch {
    // An unknown locale tag: English rules.
    category = value === 1 ? "one" : "other";
  }
  const form = forms.get(`=${value}`) ?? forms.get(category) ?? forms.get("other") ?? "";
  return form.replace(/#/g, numberText);
}

/** Fills a message's `{placeholders}` from `values`. A missing value leaves the placeholder's name, so it shows up in review. */
export function formatMessage(message: string, values: MessageValues | undefined, locale: string): string {
  if (!message.includes("{")) return message;
  let out = "";
  let i = 0;
  while (i < message.length) {
    const open = message.indexOf("{", i);
    if (open < 0) {
      out += message.slice(i);
      break;
    }
    out += message.slice(i, open);
    const end = closing(message, open);
    if (end < 0) {
      out += message.slice(open);
      break;
    }
    const inner = message.slice(open + 1, end);
    const comma = inner.indexOf(",");
    const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
    const value = values?.[name];
    if (comma >= 0 && /^\s*plural\s*,/.test(inner.slice(comma + 1))) {
      const n = typeof value === "number" ? value : Number(value ?? 0);
      const rest = inner.slice(comma + 1).replace(/^\s*plural\s*,/, "");
      out += plural(rest, n, locale, formatNumber(n, locale));
    } else if (comma >= 0 && inner.slice(comma + 1).trim() === "lower") {
      out += value == null ? `{${name}}` : inSentence(String(value), locale);
    } else {
      out += value == null ? `{${name}}` : typeof value === "number" ? formatNumber(value, locale) : value;
    }
    i = end + 1;
  }
  return out;
}

function formatNumber(n: number, locale: string): string {
  try {
    return n.toLocaleString(locale);
  } catch {
    return String(n);
  }
}

/** The `{names}` a message uses, for checking that a translation keeps them all. */
export function placeholdersOf(message: string): string[] {
  const names = new Set<string>();
  let i = 0;
  while (i < message.length) {
    const open = message.indexOf("{", i);
    if (open < 0) break;
    const end = closing(message, open);
    if (end < 0) break;
    const inner = message.slice(open + 1, end);
    const comma = inner.indexOf(",");
    // Only top-level placeholders; plural forms' own braces are text.
    names.add((comma < 0 ? inner : inner.slice(0, comma)).trim());
    i = end + 1;
  }
  return [...names].sort();
}

/**
 * A name as it reads inside a sentence: "Close legend" in English, "Legende schließen" in German, which keeps nouns
 * capitalised. Lower-cases the whole name except in languages that capitalise nouns.
 */
export function inSentence(name: string, locale: string): string {
  return /^(de|lb)\b/i.test(locale) ? name : name.toLocaleLowerCase(locale);
}

/**
 * A list in the language's own words ("A, B and C", "A, B et C"), as parts: each name with its `index` in `items`, and
 * the words between them. For lists whose names are links.
 */
export function listParts(items: string[], locale: string): { value: string; index?: number }[] {
  let parts: { type: string; value: string }[];
  try {
    parts = new Intl.ListFormat(locale, { type: "conjunction" }).formatToParts(items);
  } catch {
    parts = items.flatMap((value, i) =>
      i
        ? [
            { type: "literal", value: ", " },
            { type: "element", value },
          ]
        : [{ type: "element", value }],
    );
  }
  let next = 0;
  return parts.map((p) => (p.type === "element" ? { value: p.value, index: next++ } : { value: p.value }));
}
