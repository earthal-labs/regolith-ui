import type { ReactElement } from "react";
import { Field, type FieldProps } from "./TextField";

export interface ColorInputProps extends FieldProps {
  /** A hex colour, `#rrggbb`. */
  value: string;
  /** Called with the new colour as `#rrggbb`. */
  onChange: (value: string) => void;
  /** Only the swatch, its label kept for screen readers: for a colour in a table row or a legend list. */
  swatchOnly?: boolean;
}

/** A labelled colour picker in the same frame as `TextField`: the swatch opens the system picker, the hex shows beside it. */
export function ColorInput({ value, onChange, swatchOnly, ...field }: ColorInputProps): ReactElement {
  if (swatchOnly)
    return (
      <input
        type="color"
        className={["rgl-colorswatch", field.className].filter(Boolean).join(" ")}
        value={value}
        aria-label={field.label}
        disabled={field.disabled}
        onChange={(e) => onChange(e.target.value.toLowerCase())}
      />
    );
  return (
    <Field {...field} boxClassName="rgl-textfield__box--color">
      {(control) => (
        <>
          <input {...control} type="color" value={value} onChange={(e) => onChange(e.target.value.toLowerCase())} />
          <span className="rgl-textfield__colorvalue" aria-hidden="true">
            {value}
          </span>
        </>
      )}
    </Field>
  );
}
