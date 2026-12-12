import { cloneElement, useId, useState, type ReactElement } from "react";

export interface TooltipProps {
  /** The tip. Keep it to a few words; it repeats or adds to the element's name. */
  text: string;
  /** One focusable element (a button, a link). */
  children: ReactElement<Record<string, unknown>>;
  /** Above (default) or below the element. */
  placement?: "top" | "bottom";
}

/**
 * A short hint on hover and keyboard focus, linked with aria-describedby. Escape hides it.
 * For icon buttons, give the button its own aria-label too; the tooltip only adds a description.
 */
export function Tooltip({ text, children, placement = "top" }: TooltipProps) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <span
      className="rgl-tooltip-wrap"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
      onKeyDown={(e) => e.key === "Escape" && setShow(false)}
    >
      {cloneElement(children, { "aria-describedby": id })}
      <span id={id} role="tooltip" className={`rgl-tooltip rgl-tooltip--${placement}`} hidden={!show}>
        {text}
      </span>
    </span>
  );
}
