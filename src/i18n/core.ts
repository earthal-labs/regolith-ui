import { formatMessage, type MessageValues } from "./format";
import { en, type MessageKey } from "./messages";

/** Interface text for one language: any subset of the English keys. Missing keys fall back to English. */
export type Messages = { [K in MessageKey]?: string };

/** Looks a message up in `messages`, then English, and fills its placeholders. Plain function, for code outside React. */
export function translate(key: MessageKey, values: MessageValues | undefined, messages: Messages | undefined, locale = "en"): string {
  const text = messages?.[key] ?? en[key] ?? key;
  return formatMessage(text, values, locale);
}

/** A text given once, or once per interface language: `"About"` or `{ en: "About", de: "Über uns" }`. */
export type LocalText = string | Record<string, string>;

/** A text given once or per language, in `lang`: the exact tag, its base language (`de` for `de-CH`), English, then the first. */
export function textIn(text: LocalText, lang: string): string {
  if (typeof text === "string") return text;
  const base = lang.split("-")[0]!;
  return text[lang] ?? text[base] ?? text.en ?? Object.values(text)[0] ?? "";
}

/** A translate function: `t("site.signIn")`, `t("legend.count", { count: 3 })`. `locale` is its language, for number and date formats. */
export type Translate = ((key: MessageKey, values?: MessageValues) => string) & { locale?: string };

/** English, for headless code called without a translate function. */
export const english: Translate = (key, values) => translate(key, values, undefined, "en");
