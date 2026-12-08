import type { CSSProperties, ReactNode } from "react";

export interface ShellProps {
  /** Top bar: a title, logo, links. */
  header?: ReactNode;
  /** Left column (an ActionBar and its panel, a CatalogBrowser...). */
  start?: ReactNode;
  /** Right column. */
  end?: ReactNode;
  /** Strip under the main area (a TimeSlider, an AttributeTable...). */
  bottom?: ReactNode;
  footer?: ReactNode;
  /** Fill the viewport (default) or the parent's height. */
  fill?: "viewport" | "parent";
  className?: string;
  style?: CSSProperties;
  /** The main area, usually a <Map>. */
  children?: ReactNode;
}

/**
 * The page frame for a map app: header, start and end columns around the map, an optional bottom strip and footer.
 * Below 720px wide the columns stack under the map.
 */
export function Shell({ header, start, end, bottom, footer, fill = "viewport", className, style, children }: ShellProps) {
  return (
    <div className={["rgl-shell", `rgl-shell--${fill}`, className].filter(Boolean).join(" ")} style={style}>
      {header ? <header className="rgl-shell__header">{header}</header> : null}
      <div className="rgl-shell__body">
        {start ? <aside className="rgl-shell__start">{start}</aside> : null}
        <div className="rgl-shell__center">
          <main className="rgl-shell__main">{children}</main>
          {bottom ? <div className="rgl-shell__bottom">{bottom}</div> : null}
        </div>
        {end ? <aside className="rgl-shell__end">{end}</aside> : null}
      </div>
      {footer ? <footer className="rgl-shell__footer">{footer}</footer> : null}
    </div>
  );
}

export interface HeaderBarProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Logo or icon before the title. */
  logo?: ReactNode;
  /** Controls at the right end. */
  actions?: ReactNode;
  className?: string;
}

/** A simple app header for a Shell. The title is the page's h1. */
export function HeaderBar({ title, subtitle, logo, actions, className }: HeaderBarProps) {
  return (
    <div className={["rgl-headerbar", className].filter(Boolean).join(" ")}>
      {logo}
      <div className="rgl-headerbar__text">
        <h1 className="rgl-headerbar__title">{title}</h1>
        {subtitle ? <p className="rgl-headerbar__subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="rgl-headerbar__actions">{actions}</div> : null}
    </div>
  );
}
