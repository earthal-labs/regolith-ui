import { formatMessage, type MessageValues } from "./format";
import { en, type MessageKey } from "./messages";

/** Interface text for one language: any subset of the English keys. Missing keys fall back to English. */
export type Messages = { [K in MessageKey]?: string };

/** Looks a message up in `messages`, then English, and fills its placeholders. Plain function, for code outside React. */
export function translate(key: MessageKey, values: MessageValues | undefined, messages: Messages | undefined, locale = "en"): string {
  const text = messages?.[key] ?? en[key] ?? key;
  return formatMessage(text, values, locale);
}

/** A translate function: `t("site.signIn")`, `t("legend.count", { count: 3 })`. `locale` is its language, for number and date formats. */
export type Translate = ((key: MessageKey, values?: MessageValues) => string) & { locale?: string };

/** English, for headless code called without a translate function. */
export const english: Translate = (key, values) => translate(key, values, undefined, "en");
