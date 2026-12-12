import { useId, type ReactNode } from "react";

export interface ProgressBarProps {
  /** Accessible name, and the visible label unless `hideLabel`. */
  label: string;
  /** Done so far, 0 to 1. Leave out while the total is unknown (an indeterminate, sliding bar). */
  value?: number;
  /** Text on the right, e.g. "12 of 40 files". Defaults to the percentage when `value` is set. */
  text?: ReactNode;
  /** Colour for how it ended. Default "progress". */
  status?: "progress" | "success" | "error";
  /** Hide the label visually; screen readers still announce it. */
  hideLabel?: boolean;
  /** "sm" is a hairline for inside cards and headers. Default "md". */
  size?: "sm" | "md";
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** How far a task has got: an upload, an export, a catalog ingest. */
export function ProgressBar({ label, value, text, status = "progress", hideLabel, size = "md", className }: ProgressBarProps) {
  const id = useId();
  const pct = value === undefined ? undefined : Math.round(Math.min(1, Math.max(0, value)) * 100);
  const right = text ?? (pct === undefined ? null : `${pct}%`);
  return (
    <div className={[`rgl-progress rgl-progress--${status} rgl-progress--${size}`, className].filter(Boolean).join(" ")}>
      {!hideLabel || right ? (
        <div className="rgl-progress__head">
          <span id={id} className={hideLabel ? "rgl-visually-hidden" : "rgl-progress__label"}>
            {label}
          </span>
          {right !== null ? (
            <span className="rgl-progress__text" aria-hidden="true">
              {right}
            </span>
          ) : null}
        </div>
      ) : (
        <span id={id} className="rgl-visually-hidden">
          {label}
        </span>
      )}
      <div
        className="rgl-progress__track"
        role="progressbar"
        aria-labelledby={id}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={typeof right === "string" ? right : undefined}
        data-indeterminate={pct === undefined || undefined}
      >
        <span className="rgl-progress__fill" style={pct === undefined ? undefined : { inlineSize: `${pct}%` }} />
      </div>
    </div>
  );
}
