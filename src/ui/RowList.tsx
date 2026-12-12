import type { ReactElement, ReactNode } from "react";

export interface RowListItem {
  id: string;
  /** An avatar or icon before the text. */
  lead?: ReactNode;
  title: ReactNode;
  /** A chip after the title ("Current", "Built-in"). */
  badge?: ReactNode;
  /** One short line under the title. */
  meta?: ReactNode;
  /** A button or menu at the end of the row. */
  action?: ReactNode;
}

export interface RowListProps {
  /** The rows, top to bottom. */
  items: RowListItem[];
  /** Accessible name for the list. */
  label: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A plain list of rows (versions, activity, findings, roles): lead, title with a badge, one meta line, an action at
 * the end. On phones the action drops under the text, so a row never scrolls sideways.
 */
export function RowList({ items, label, className }: RowListProps): ReactElement {
  return (
    <ul className={["rgl-rows", className].filter(Boolean).join(" ")} aria-label={label}>
      {items.map((r) => (
        <li key={r.id} className="rgl-rows__row">
          {r.lead ? <span className="rgl-rows__lead">{r.lead}</span> : null}
          <span className="rgl-rows__main">
            <span className="rgl-rows__title">
              <span className="rgl-rows__text">{r.title}</span>
              {r.badge ? <span className="rgl-rows__badge">{r.badge}</span> : null}
            </span>
            {r.meta ? <span className="rgl-rows__meta">{r.meta}</span> : null}
          </span>
          {r.action ? <span className="rgl-rows__action">{r.action}</span> : null}
        </li>
      ))}
    </ul>
  );
}
