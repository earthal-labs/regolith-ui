import { Search } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Chip } from "../ui/Chip";

export interface CatalogHeroProps {
  title?: ReactNode;
  /** 1 (default) when the hero opens the page; 2 under an app header that has the h1. */
  headingLevel?: 1 | 2;
  /** One line under the title. */
  text?: ReactNode;
  query: string;
  onQuery: (query: string) => void;
  /** Placeholder for the search. Default "Search datasets, places, variables". */
  placeholder?: string;
  /** Big numbers under the search: 24 datasets, 6 providers. */
  stats?: { value: number | string; label: string }[];
  /** Shortcut tags under the search; they toggle like filters. */
  topics?: string[];
  selectedTopics?: string[];
  onTopic?: (topic: string) => void;
  /**
   * The catalog is still loading: hold the place of a missing title, text, topics and stats with quiet bars of the same
   * height, so the search box and everything under the hero don't jump down when they arrive.
   */
  loading?: boolean;
  className?: string;
}

/** The top of a data catalog page: title, a big search, topic shortcuts and a few headline numbers, on a dark map-like band. */
export function CatalogHero({
  title,
  headingLevel = 1,
  text,
  query,
  onQuery,
  placeholder = "Search datasets, places, variables",
  stats,
  topics,
  selectedTopics = [],
  onTopic,
  loading = false,
  className,
}: CatalogHeroProps) {
  const id = useId();
  const H = `h${headingLevel}` as const;
  return (
    <section className={["rgl-hero", className].filter(Boolean).join(" ")} aria-label="Search the catalog">
      <div className="rgl-hero__inner">
        {title ? (
          <H className="rgl-hero__title">{title}</H>
        ) : loading ? (
          <span className="rgl-hero__title rgl-hero__pending" style={{ inlineSize: "min(22rem, 70%)" }} aria-hidden="true" />
        ) : null}
        {text ? (
          <p className="rgl-hero__text">{text}</p>
        ) : loading ? (
          <span className="rgl-hero__text rgl-hero__pending" style={{ inlineSize: "min(30rem, 90%)" }} aria-hidden="true" />
        ) : null}
        <form className="rgl-hero__search" role="search" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor={id} className="rgl-visually-hidden">
            Search datasets
          </label>
          <Search size={20} aria-hidden="true" className="rgl-hero__searchicon" />
          <input id={id} type="search" value={query} placeholder={placeholder} onChange={(e) => onQuery(e.target.value)} />
        </form>
        {topics?.length && onTopic ? (
          <ul className="rgl-hero__topics" aria-label="Popular tags">
            {topics.map((t) => (
              <li key={t}>
                <Chip onClick={() => onTopic(t)} selected={selectedTopics.includes(t)}>
                  {t}
                </Chip>
              </li>
            ))}
          </ul>
        ) : loading ? (
          <span className="rgl-hero__topics rgl-hero__pending rgl-hero__pending--topics" aria-hidden="true" />
        ) : null}
        {stats?.length ? (
          <dl className="rgl-hero__stats">
            {stats.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        ) : loading ? (
          <span className="rgl-hero__stats rgl-hero__pending rgl-hero__pending--stats" aria-hidden="true" />
        ) : null}
      </div>
    </section>
  );
}
