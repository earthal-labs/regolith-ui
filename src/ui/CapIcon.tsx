import type { ReactElement, ReactNode } from "react";

/**
 * Holds an icon on the optical middle of the text beside it: a box one cap-height tall that sits on the baseline (the
 * row aligns items by baseline), with the icon centred on it. Works for any font and for text that wraps, where
 * centring on the line box leaves icons a pixel or two low.
 */
export function CapIcon({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return <span className={["rgl-capicon", className].filter(Boolean).join(" ")}>{children}</span>;
}
