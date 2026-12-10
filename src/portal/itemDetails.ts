// An item's editable details (ItemDetailsEdit): cleaning them and writing them into a STAC collection. Pure, so a
// backend can run the same rules (it is exported from the core entry).
import type { ItemDetailsEdit } from "./types";

/** The longest summary kept: one or two sentences for cards and the top of the item page. */
export const SUMMARY_MAX = 300;

/** The tags as typed ("heat, forecast") and as a list. Exported for tests. */
export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,\n]/)
    .map((t) => t.trim())
    .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
    .slice(0, 30);
}

/** Only what an editor may set, trimmed: empty text clears a field (as null), absent leaves it. */
export function itemDetailsFields(input: ItemDetailsEdit): ItemDetailsEdit {
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : v === null ? null : undefined);
  const out: ItemDetailsEdit = {
    title: typeof input.title === "string" ? input.title.trim().slice(0, 200) || undefined : undefined,
    summary: text(input.summary, SUMMARY_MAX),
    description: text(input.description, 20_000),
    terms: text(input.terms, 10_000),
    acknowledgements: text(input.acknowledgements, 5_000),
    license: typeof input.license === "string" && /^[A-Za-z0-9.+-]{1,64}$/.test(input.license.trim()) ? input.license.trim() : undefined,
    keywords: Array.isArray(input.keywords) ? parseTags(input.keywords.filter((k) => typeof k === "string").join(",")) : undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as ItemDetailsEdit;
}

/**
 * A STAC collection with the details applied: title, description, keywords and licence in their STAC fields, the summary,
 * terms and acknowledgements as `regolith:summary`, `regolith:terms` and `regolith:acknowledgements`. A null clears a
 * field. `updated` is stamped with `now`. Everything else in the collection is kept as it was.
 */
export function applyItemDetails<T extends Record<string, unknown>>(collection: T, edit: ItemDetailsEdit, now = new Date().toISOString()): T {
  const d = itemDetailsFields(edit);
  const out: Record<string, unknown> = { ...collection };
  const put = (key: string, v: unknown) => {
    if (v === undefined) return;
    if (v === null) delete out[key];
    else out[key] = v;
  };
  put("title", d.title);
  // STAC requires a description: clearing it leaves an empty one.
  if (d.description !== undefined) out.description = d.description ?? "";
  put("regolith:summary", d.summary);
  put("regolith:terms", d.terms);
  put("regolith:acknowledgements", d.acknowledgements);
  if (d.keywords !== undefined) {
    if (d.keywords.length) out.keywords = d.keywords;
    else delete out.keywords;
  }
  put("license", d.license);
  out.updated = now;
  return out as T;
}

/** The editable details as a STAC collection holds them, for an editor's starting values. */
export function itemDetailsOf(collection: Record<string, unknown>): ItemDetailsEdit {
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  return {
    title: str(collection.title) ?? str(collection.id),
    summary: str(collection["regolith:summary"]),
    description: str(collection.description),
    terms: str(collection["regolith:terms"]),
    acknowledgements: str(collection["regolith:acknowledgements"]),
    keywords: Array.isArray(collection.keywords) ? collection.keywords.filter((k): k is string => typeof k === "string") : [],
    license: str(collection.license),
  };
}
