import { Check } from "lucide-react";
import { useId, type ReactElement, type ReactNode } from "react";
import { useT } from "../i18n/I18n";

export interface Swatch<T extends string = string> {
  value: T;
  label: string;
  /** What the swatch shows: any CSS background (a colour, a gradient, `center / cover url(...)`). */
  swatch: string;
}

export interface SwatchPickerProps<T extends string = string> {
  /** The group's legend. */
  label: string;
  /** The selected swatch's value, or undefined for none. */
  value: T | undefined;
  /** Called with the chosen swatch's value. */
  onChange: (value: T) => void;
  /** The swatches: a value, a name for screen readers and the colours to draw. */
  options: readonly Swatch<T>[];
  /** `tile` a picture with its name under it (basemaps), `bar` a wide strip (colour ramps), `circle` a round colour. */
  shape?: "tile" | "bar" | "circle";
  /** Show each option's name under it (`tile` only; the others keep it for screen readers and the tooltip). */
  showLabels?: boolean;
  /** Add an "any colour" swatch that opens the system colour picker (`circle` only). */
  anyColor?: { value: string; onChange: (hex: string) => void; label?: string };
  /** Hide the label visually; screen readers still announce it. */
  hideLabel?: boolean;
  /** Help under the legend. */
  hint?: ReactNode;
  /** Shown after the swatches, such as a Reverse switch. */
  children?: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** One choice from a set of colours, colour ramps or pictures: radio buttons drawn as swatches, with one selected look. */
export function SwatchPicker<T extends string = string>({
  label,
  value,
  onChange,
  options,
  shape = "tile",
  showLabels = shape === "tile",
  anyColor,
  hideLabel,
  hint,
  children,
  className,
}: SwatchPickerProps<T>): ReactElement {
  const t = useT();
  const name = useId();
  const custom = anyColor && !options.some((o) => o.value === value);
  return (
    <fieldset className={["rgl-swatches", `rgl-swatches--${shape}`, className].filter(Boolean).join(" ")}>
      <legend className={hideLabel ? "rgl-visually-hidden" : "rgl-swatches__legend"}>{label}</legend>
      {hint ? <p className="rgl-swatches__hint">{hint}</p> : null}
      <div className="rgl-swatches__grid">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <label key={o.value} className="rgl-swatches__option" title={showLabels ? undefined : o.label} data-on={on || undefined}>
              <input type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)} />
              <span className="rgl-swatches__swatch" style={{ background: o.swatch }} aria-hidden="true">
                {on && shape === "circle" ? <Check size={16} /> : null}
              </span>
              <span className={showLabels ? "rgl-swatches__label" : "rgl-visually-hidden"}>{o.label}</span>
            </label>
          );
        })}
        {anyColor ? (
          <label className="rgl-swatches__option rgl-swatches__option--any" title={anyColor.label ?? t("swatch.any")} data-on={custom || undefined}>
            <input
              type="color"
              value={anyColor.value}
              aria-label={anyColor.label ?? t("swatch.any")}
              onChange={(e) => anyColor.onChange(e.target.value.toLowerCase())}
            />
            <span className="rgl-swatches__swatch" aria-hidden="true" />
          </label>
        ) : null}
      </div>
      {children}
    </fieldset>
  );
}
