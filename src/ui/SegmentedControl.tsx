import { useId } from "react";

export interface SegmentedControlProps<T extends string> {
  /** The group's name for screen readers. */
  label: string;
  /** The segments, left to right. Keep them to a few short words. */
  options: { value: T; label: string }[];
  /** The selected segment's value. */
  value: T;
  /** Called with the newly selected value. */
  onChange: (value: T) => void;
  /** Hide the visible label (it stays for screen readers). */
  hideLabel?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A small set of mutually exclusive options shown side by side (radio buttons underneath). */
export function SegmentedControl<T extends string>({ label, options, value, onChange, hideLabel, className }: SegmentedControlProps<T>) {
  const name = useId();
  return (
    <fieldset className={["rgl-segmented", className].filter(Boolean).join(" ")}>
      <legend className={hideLabel ? "rgl-visually-hidden" : "rgl-segmented__legend"}>{label}</legend>
      <div className="rgl-segmented__options">
        {options.map((o) => (
          <label key={o.value} className="rgl-segmented__option">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
