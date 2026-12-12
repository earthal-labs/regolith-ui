import { useId, type ReactElement } from "react";

export interface SliderProps {
  /** Visible label. */
  label: string;
  /** The current value. */
  value: number;
  /** Called with the new value while dragging and on arrow keys. */
  onChange: (value: number) => void;
  /** Lowest value. Default 0. */
  min?: number;
  /** Highest value. Default 100. */
  max?: number;
  /** Size of one step. Default 1. */
  step?: number;
  /** The value as words, shown beside the slider and read by screen readers: `(v) => \`${v}%\``. */
  format?: (value: number) => string;
  /** Turn the control off. */
  disabled?: boolean;
  /** Hide the label visually; screen readers still announce it. */
  hideLabel?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A labelled range slider on one row: label, track, value. For a layer's opacity, a line's width. */
export function Slider({ label, value, onChange, min = 0, max = 100, step = 1, format = String, disabled, hideLabel, className }: SliderProps): ReactElement {
  const id = useId();
  const text = format(value);
  return (
    <div className={["rgl-slider", hideLabel ? "rgl-slider--nolabel" : null, className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={hideLabel ? "rgl-visually-hidden" : "rgl-slider__label"}>
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="rgl-slider__value" aria-hidden="true">
        {text}
      </span>
    </div>
  );
}
