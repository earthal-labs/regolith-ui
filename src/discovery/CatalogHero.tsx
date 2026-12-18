import { type ReactNode } from "react";
import { HeroBackdrop, HeroSearch, HeroStats, HeroTopics, type HeroStat } from "./HeroParts";
import { useT } from "../i18n/I18n";

export interface CatalogHeroProps {
  /** The big heading, such as the catalog's title. */
  title?: ReactNode;
  /** 1 (default) when the hero opens the page; 2 under an app header that has the h1. */
  headingLevel?: 1 | 2;
  /** One line under the title. */
  text?: ReactNode;
  /** The text in the search box. */
  query: string;
  /** Called on every keystroke in the search box. */
  onQuery: (query: string) => void;
  /** Placeholder for the search. Default "Search datasets, places, variables". */
  placeholder?: string;
  /** Big numbers under the search: 24 datasets, 6 providers. */
  stats?: HeroStat[];
  /** Shortcut tags under the search; they toggle like filters. */
  topics?: string[];
  /** Topics that are on, drawn as pressed chips. */
  selectedTopics?: string[];
  /** Called with a topic when its chip is pressed. Without it no topic chips show. */
  onTopic?: (topic: string) => void;
  /**
   * The catalog is still loading: hold the place of a missing title, text, topics and stats with quiet bars of the same
   * height, so the search box and everything under the hero don't jump down when they arrive.
   */
  loading?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The top of a data catalog page: title, a big search, topic shortcuts and a few headline numbers, on the same dark
 * contour band as the home page (HomePage), with the same search box.
 */
export function CatalogHero({
  title,
  headingLevel = 1,
  text,
  query,
  onQuery,
  placeholder,
  stats,
  topics,
  selectedTopics = [],
  onTopic,
  loading = false,
  className,
}: CatalogHeroProps) {
  const t = useT();
  const H = `h${headingLevel}` as const;
  return (
    <section className={["rgl-hero", className].filter(Boolean).join(" ")} aria-label={t("catalog.searchRegion")}>
      <HeroBackdrop />
      <div className="rgl-hero__inner">
        {title ? (
          <H className="rgl-hero__title">{title}</H>
        ) : loading ? (
          <span className="rgl-hero__title rgl-hero__pending" style={{ inlineSize: "min(22rem, 70%)" }} aria-hidden="true" />
        ) : null}
        {text ? (
          <p className="rgl-hero__text rgl-hero__text--catalog">{text}</p>
        ) : loading ? (
          <span className="rgl-hero__text rgl-hero__text--catalog rgl-hero__pending" style={{ inlineSize: "min(30rem, 90%)" }} aria-hidden="true" />
        ) : null}
        <HeroSearch value={query} onChange={onQuery} placeholder={placeholder} />
        {topics?.length && onTopic ? (
          <HeroTopics topics={topics} onTopic={onTopic} selected={selectedTopics} />
        ) : loading ? (
          <span className="rgl-hero__topics rgl-hero__pending rgl-hero__pending--topics" aria-hidden="true" />
        ) : null}
        {stats?.length ? (
          <HeroStats stats={stats} />
        ) : loading && stats ? (
          // Only a hero given stats holds a place for them.
          <span className="rgl-hero__stats rgl-hero__pending rgl-hero__pending--stats" aria-hidden="true" />
        ) : null}
      </div>
    </section>
  );
}
