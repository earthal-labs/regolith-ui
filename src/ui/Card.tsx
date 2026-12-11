import type { ReactElement, ReactNode } from "react";

export interface CardProps {
  title: ReactNode;
  /** Makes the whole card a link. */
  href?: string;
  /** Makes the whole card a button (ignored with `href`). */
  onClick?: () => void;
  /** Picture across the top. */
  image?: string;
  /** Alternative text for the picture; leave empty when the title says it all. */
  imageAlt?: string;
  /** A short line above the title, such as a type ("Web map"). */
  eyebrow?: ReactNode;
  /** A line under the body, such as who published it and when. */
  footer?: ReactNode;
  /** Heading level of the title. Default 3. */
  headingLevel?: 2 | 3 | 4;
  className?: string;
  children?: ReactNode;
}

/**
 * A plain card: picture, title, text and a footer, with the same frame as the catalog's dataset cards. With `href` or
 * `onClick` the whole card is one target, while the title stays the link's name for screen readers.
 */
export function Card({ title, href, onClick, image, imageAlt = "", eyebrow, footer, headingLevel = 3, className, children }: CardProps): ReactElement {
  const Heading = `h${headingLevel}` as const;
  const name = href ? (
    <a className="rgl-card__link" href={href}>
      {title}
    </a>
  ) : onClick ? (
    <button type="button" className="rgl-card__link" onClick={onClick}>
      {title}
    </button>
  ) : (
    title
  );
  return (
    <article className={["rgl-card", href || onClick ? "rgl-card--action" : "rgl-card--static", className].filter(Boolean).join(" ")}>
      {image ? <img className="rgl-card__thumb" src={image} alt={imageAlt} loading="lazy" /> : null}
      <div className="rgl-card__body">
        {eyebrow ? <p className="rgl-card__eyebrow">{eyebrow}</p> : null}
        <Heading className="rgl-card__title">{name}</Heading>
        {children ? <div className="rgl-card__text">{children}</div> : null}
      </div>
      {footer ? <div className="rgl-card__footer">{footer}</div> : null}
    </article>
  );
}
