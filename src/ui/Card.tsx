import { Children, isValidElement, type ReactElement, type ReactNode } from "react";

export interface CardLinkProps {
  /** Where the card goes. With `onOpen` too, a plain click calls `onOpen` and a new-tab click follows the link. */
  href?: string;
  /** What opening the card does (a button when there is no `href`). */
  onOpen?: () => void;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** The card's content. */
  children: ReactNode;
}

/**
 * The title of a card that is one target: a link or a button whose hit area the card's CSS stretches over the whole
 * card, while screen readers hear only the title. `Card` and `DatasetCard` use it; use it for a card of your own.
 */
export function CardLink({ href, onOpen, className = "rgl-card__link", children }: CardLinkProps): ReactElement {
  if (href)
    return (
      <a
        className={className}
        href={href}
        onClick={
          onOpen
            ? (e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                onOpen();
              }
            : undefined
        }
      >
        {children}
      </a>
    );
  return (
    <button type="button" className={className} onClick={onOpen}>
      {children}
    </button>
  );
}

export interface CardProps {
  /** The card's heading. */
  title: ReactNode;
  /** Makes the whole card a link. */
  href?: string;
  /** Makes the whole card a button (ignored with `href`). */
  onClick?: () => void;
  /** Picture across the top. */
  image?: string;
  /** Alternative text for the picture; leave empty when the title says it all. */
  imageAlt?: string;
  /** Your own picture across the top instead of `image` (a thumbnail component); it fills the same 3:2 frame. */
  media?: ReactNode;
  /** A short line above the title, such as a type ("Web map"). */
  eyebrow?: ReactNode;
  /** A line under the body, such as who published it and when. */
  footer?: ReactNode;
  /** Heading level of the title. Default 3. */
  headingLevel?: 2 | 3 | 4;
  /** Element for the card: `article` (default) or `li` when it sits in a list. */
  as?: "article" | "li" | "div";
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** The card's body. Text (or paragraphs) is cut to three lines; anything else, such as a row of chips, shows whole. */
  children?: ReactNode;
}

/** True when the body is only text or paragraphs, which the card clamps to three lines. */
function isTextBody(children: ReactNode): boolean {
  return Children.toArray(children).every((c) => typeof c === "string" || typeof c === "number" || (isValidElement(c) && c.type === "p"));
}

/**
 * A plain card: picture, title, text and a footer, with the same frame as the catalog's dataset cards. With `href` or
 * `onClick` the whole card is one target, while the title stays the link's name for screen readers.
 */
export function Card({
  title,
  href,
  onClick,
  image,
  imageAlt = "",
  media,
  eyebrow,
  footer,
  headingLevel = 3,
  as: Root = "article",
  className,
  children,
}: CardProps): ReactElement {
  const Heading = `h${headingLevel}` as const;
  const name =
    href || onClick ? (
      <CardLink href={href} onOpen={href ? undefined : onClick}>
        {title}
      </CardLink>
    ) : (
      title
    );
  return (
    <Root className={["rgl-card", href || onClick ? "rgl-card--action" : "rgl-card--static", className].filter(Boolean).join(" ")}>
      {media ? (
        <div className="rgl-card__thumb rgl-card__media">{media}</div>
      ) : image ? (
        <img className="rgl-card__thumb" src={image} alt={imageAlt} loading="lazy" />
      ) : null}
      <div className="rgl-card__body">
        {eyebrow ? <p className="rgl-card__eyebrow">{eyebrow}</p> : null}
        <Heading className="rgl-card__title">{name}</Heading>
        {children ? <div className={isTextBody(children) ? "rgl-card__text" : "rgl-card__content"}>{children}</div> : null}
      </div>
      {footer ? <div className="rgl-card__footer">{footer}</div> : null}
    </Root>
  );
}
