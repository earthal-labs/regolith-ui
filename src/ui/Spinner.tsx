import type { ReactElement } from "react";

export interface SpinnerProps {
  /** "sm" 1rem (inside buttons and fields), "md" 1.5rem (default), "lg" 2.5rem (a page or panel). */
  size?: "sm" | "md" | "lg";
  /** Read to screen readers. Without one the spinner is decorative: put the words next to it yourself. */
  label?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A busy indicator on its own. `Loader` pairs one with visible text; use this inside buttons, fields and cards. */
export function Spinner({ size = "md", label, className }: SpinnerProps): ReactElement {
  const cls = [`rgl-spinner rgl-spinner--${size}`, className].filter(Boolean).join(" ");
  if (!label) return <span className={cls} aria-hidden="true" />;
  return (
    <span className={cls} role="status">
      <span className="rgl-visually-hidden">{label}</span>
    </span>
  );
}
