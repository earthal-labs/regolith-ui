import type { ReactElement, ReactNode } from "react";

export interface PageHeaderProps {
  /** The page title, drawn as its one `h1`. */
  title: ReactNode;
  /** A count after the title, e.g. the number of items: "My content (3)". */
  count?: number;
  /** The page's main action(s), at the right: "Add data", "Create group". */
  actions?: ReactNode;
  /** Default 1: the page's own heading. */
  level?: 1 | 2 | 3;
  /** An id for the heading, to point `aria-labelledby` or a skip link at it. */
  id?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The top of a portal page (My content, Groups, Settings, Organization): title and count on the left, the main
 * action on the right, the same on every page.
 */
export function PageHeader({ title, count, actions, level = 1, id, className }: PageHeaderProps): ReactElement {
  const H = `h${level}` as const;
  return (
    <div className={["rgl-pagehead", className].filter(Boolean).join(" ")}>
      <H id={id} className="rgl-pagehead__title">
        {title}
        {count !== undefined ? <span className="rgl-pagehead__count"> ({count})</span> : null}
      </H>
      {actions ? <div className="rgl-pagehead__actions">{actions}</div> : null}
    </div>
  );
}
