import type { CSSProperties, ReactNode } from "react";

export interface SkeletonProps {
  /** "text" lines, a "rect" block (an image, a chart) or a "circle" (an avatar). Default "text". */
  shape?: "text" | "rect" | "circle";
  /** For text: how many lines; the last is shorter. Default 1. */
  lines?: number;
  /** Any CSS width. Default: the full line, or a square for "circle". */
  width?: CSSProperties["width"];
  /** Any CSS height, for "rect" and "circle". */
  height?: CSSProperties["height"];
  /** For text: sit in a line of text and keep that line's height, for one value on its way beside a label that is already known. */
  inline?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A grey placeholder in the shape of content that's on its way, so the page doesn't jump when it lands. Decorative:
 * pair it with one `Loader` or a status message for screen readers. The shimmer stops under reduced motion.
 */
export function Skeleton({ shape = "text", lines = 1, width, height, inline = false, className }: SkeletonProps) {
  const cls = [`rgl-skeleton rgl-skeleton--${shape}`, className].filter(Boolean).join(" ");
  if (shape !== "text") return <span className={cls} style={{ width, height }} aria-hidden="true" />;
  if (inline) return <span className={`${cls} rgl-skeleton--inline`} style={{ width, height }} aria-hidden="true" />;
  return (
    <span className="rgl-skeleton-lines" style={{ width }} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={cls} style={{ height, width: lines > 1 && i === lines - 1 ? "60%" : undefined }} />
      ))}
    </span>
  );
}

export interface EmptyStateProps {
  /** A large icon above the heading. */
  icon?: ReactNode;
  /** One short line on what is empty: "No datasets yet". */
  heading: ReactNode;
  /** Heading level for its title, to fit the outline of the page around it (1 when the state is the whole page). */
  headingLevel?: 1 | 2 | 3 | 4;
  /** What to do about it: a sentence, a button or both. */
  children?: ReactNode;
  /** A button or link that gets the person out of the empty state ("Clear filters"). */
  action?: ReactNode;
  /** The small form, for a tool panel beside the map: less padding, a smaller icon and heading. */
  compact?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** What shows where results would be: nothing matched, nothing yet, or no access. One line and one way out. */
export function EmptyState({ icon, heading, headingLevel = 3, children, action, compact = false, className }: EmptyStateProps) {
  const H = `h${headingLevel}` as const;
  return (
    <div className={["rgl-empty", compact ? "rgl-empty--compact" : "", className].filter(Boolean).join(" ")}>
      {icon ? (
        <span className="rgl-empty__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <H className="rgl-empty__heading">{heading}</H>
      {children ? <div className="rgl-empty__text">{children}</div> : null}
      {action ? <div className="rgl-empty__action">{action}</div> : null}
    </div>
  );
}
