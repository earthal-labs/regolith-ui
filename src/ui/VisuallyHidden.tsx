import type { ReactElement, ReactNode } from "react";

export interface VisuallyHiddenProps {
  /** Text for screen readers only. */
  children: ReactNode;
  /** An id, so `aria-describedby` can point at it. */
  id?: string;
}

/** Text for screen readers only: a label for an icon, a word that the layout already shows by position. */
export function VisuallyHidden({ children, id }: VisuallyHiddenProps): ReactElement {
  return (
    <span className="rgl-visually-hidden" id={id}>
      {children}
    </span>
  );
}
