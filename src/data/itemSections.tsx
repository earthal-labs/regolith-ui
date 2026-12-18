import { ExternalLink } from "lucide-react";
import type { ElementType, ReactElement, ReactNode } from "react";
import { safeHref } from "../catalog/url";
import type { CatalogLanguage } from "../catalog/types";
import { Chip } from "../ui/Chip";
import { Markdown } from "../ui/Markdown";
import { useI18n, useT } from "../i18n/I18n";
import { listParts } from "../i18n/format";

/**
 * The standard sections of an item page, shared by datasets and web maps so every item reads the same way:
 * the Overview tab holds Summary, Description, the item's own section (Layers for a map), Terms of use and
 * Acknowledgements; the side column holds Details (always the same rows, "Not given" when unknown), Tags and how to
 * use the item. Fields are in docs/catalog-conventions.md (`regolith:summary`, `regolith:terms`,
 * `regolith:acknowledgements`).
 */

/** Long-form catalog text (Markdown, rendered without raw HTML; bare web addresses become links). */
export function ItemText({ text, headingBase = 3 }: { text: string; headingBase?: 2 | 3 | 4 }): ReactElement {
  return <Markdown headingBase={headingBase}>{text}</Markdown>;
}

/** A string field of the collection, trimmed, or undefined. */
export function textField(raw: Record<string, unknown>, key: string, max = 20_000): string | undefined {
  const v = raw[key];
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}

/** The first sentence of a text, for a summary that wasn't written. */
export function firstSentence(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const first = text
    .trim()
    .split(/\n/)[0]!
    .split(/(?<=[.!?])\s/)[0]!;
  return first.length > 300 ? `${first.slice(0, 297)}…` : first;
}

export interface OverviewProps {
  /** The language the catalog's text is in, when it may differ from the page's: it is marked so screen readers read it right. */
  language?: CatalogLanguage;
  /** One or two sentences, shown first as the lead. */
  summary?: string;
  /** The full description. */
  description?: string;
  /** The item's own section after the description, e.g. a web map's layers. */
  extra?: { title: string; content: ReactNode };
  /** The licence id or name, and the link to its text. */
  licence?: string;
  /** Link to the licence's text. */
  licenceHref?: string;
  /** Extra conditions beyond the licence. */
  terms?: string;
  /** Credit for the data: the item's own text and its providers. */
  acknowledgements?: string;
  /** Organisations credited for the data, each linked when it has a URL. */
  providers?: { name: string; url?: string }[];
  /** Links to more (documentation, the original source). */
  links?: { label: string; href: string }[];
  /** Heading level of its section titles. */
  headingLevel: 2 | 3 | 4;
}

/**
 * The Overview tab: the standard sections, each only when it has something to say, except Description. Item pages put the
 * licence and terms in their own Terms tab (ItemTerms) and leave them out here.
 */
export function ItemOverview({
  summary,
  description,
  extra,
  licence,
  licenceHref,
  terms,
  acknowledgements,
  providers = [],
  links = [],
  headingLevel,
  language,
}: OverviewProps): ReactElement {
  const { t, locale } = useI18n();
  const dataFrom = t("item.dataFrom", { list: "\u0000" }).split("\u0000");
  const own = language ? { lang: language.code, dir: language.dir } : {};
  const H = `h${headingLevel}` as ElementType;
  // Headings inside the text sit under the section titles.
  const sub = Math.min(4, headingLevel + 1) as 3 | 4;
  // A summary taken from the description's first sentence would only repeat it, so the lead shows a written one.
  const lead = summary && !description?.trim().startsWith(summary.trim()) ? summary : undefined;
  return (
    <div className="rgl-itemsec">
      {lead ? (
        <p className="rgl-itemsec__lead" {...own}>
          {lead}
        </p>
      ) : null}
      <section className="rgl-itemsec__section">
        <H className="rgl-itemsec__title">{t("item.description")}</H>
        {description ? (
          <div {...own}>
            <ItemText text={description} headingBase={sub} />
          </div>
        ) : (
          <p className="rgl-muted">{t("item.noDescription")}</p>
        )}
        {links.length ? (
          <ul className="rgl-plain-list rgl-item__links">
            {links.map((l) => (
              <li key={l.href}>
                <a href={safeHref(l.href)}>
                  {l.label}
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {extra ? (
        <section className="rgl-itemsec__section">
          <H className="rgl-itemsec__title">{extra.title}</H>
          {extra.content}
        </section>
      ) : null}
      {licence || terms ? (
        <section className="rgl-itemsec__section">
          <H className="rgl-itemsec__title">{t("item.termsOfUse")}</H>
          {licence ? (
            <p>
              {t("item.licenceLabel")}{" "}
              {licenceHref ? (
                <a href={safeHref(licenceHref)} className="rgl-item__inlinelink">
                  {licence}
                </a>
              ) : (
                <strong>{licence}</strong>
              )}
            </p>
          ) : null}
          {terms ? (
            <div {...own}>
              <ItemText text={terms} headingBase={sub} />
            </div>
          ) : null}
        </section>
      ) : null}
      {acknowledgements || providers.length ? (
        <section className="rgl-itemsec__section">
          <H className="rgl-itemsec__title">{t("item.acknowledgements")}</H>
          {acknowledgements ? (
            <div {...own}>
              <ItemText text={acknowledgements} headingBase={sub} />
            </div>
          ) : null}
          {providers.length ? (
            <p>
              {dataFrom[0]}
              {listParts(
                providers.map((p) => p.name),
                locale,
              ).map((part, k) =>
                part.index === undefined ? (
                  part.value
                ) : (
                  <span key={k}>
                    {providers[part.index]!.url ? (
                      <a href={safeHref(providers[part.index]!.url)} className="rgl-item__inlinelink">
                        {part.value}
                      </a>
                    ) : (
                      part.value
                    )}
                  </span>
                ),
              )}
              {dataFrom[1]}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

/** The Details card: the same rows on every item, in the same order, "Not given" where the catalog doesn't say. */
export function ItemFacts({ rows, headingLevel }: { rows: [string, string | undefined][]; headingLevel: 2 | 3 | 4 }): ReactElement {
  const t = useT();
  const H = `h${headingLevel}` as ElementType;
  return (
    <section className="rgl-item__card">
      <H className="rgl-item__subtitle">{t("item.details")}</H>
      <dl className="rgl-item__facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className={v ? undefined : "rgl-muted"}>{v ?? t("item.notGiven")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The Tags card, or nothing. */
export function ItemTags({ tags, headingLevel }: { tags: string[]; headingLevel: 2 | 3 | 4 }): ReactElement | null {
  const t = useT();
  const H = `h${headingLevel}` as ElementType;
  if (!tags.length) return null;
  return (
    <section className="rgl-item__card">
      <H className="rgl-item__subtitle">{t("item.tags")}</H>
      <ul className="rgl-item__tags">
        {tags.map((k) => (
          <li key={k}>
            <Chip size="sm">{k}</Chip>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The Terms tab: the licence (linked to its text when the catalog gives one) and any further conditions. Every item has
 * the tab, so people always know where to look; when the catalog says nothing, it says so.
 */
export function ItemTerms({
  licence,
  licenceHref,
  terms,
  headingLevel,
}: {
  licence?: string;
  licenceHref?: string;
  terms?: string;
  headingLevel: 2 | 3 | 4;
}): ReactElement {
  const t = useT();
  const H = `h${headingLevel}` as ElementType;
  const sub = Math.min(4, headingLevel + 1) as 3 | 4;
  return (
    <div className="rgl-itemsec">
      <section className="rgl-itemsec__section">
        <H className="rgl-itemsec__title">{t("info.licence")}</H>
        {licence ? (
          <p>
            {licenceHref ? (
              <a href={safeHref(licenceHref)} className="rgl-item__inlinelink">
                {licence}
              </a>
            ) : (
              <strong>{licence}</strong>
            )}
          </p>
        ) : (
          <p className="rgl-muted">{t("item.noLicence")}</p>
        )}
      </section>
      {terms ? (
        <section className="rgl-itemsec__section">
          <H className="rgl-itemsec__title">{t("item.termsOfUse")}</H>
          <ItemText text={terms} headingBase={sub} />
        </section>
      ) : null}
    </div>
  );
}

/** An item page's side column (Details, Tags, Use in your GIS), for the Overview text to end with it. */
export function itemSideColumn(box: HTMLElement): HTMLElement | null {
  return box.closest(".rgl-item__body")?.querySelector<HTMLElement>(":scope > .rgl-item__side") ?? null;
}
