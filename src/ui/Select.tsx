import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import { Field, type FieldProps } from "./TextField";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> extends FieldProps {
  /** The selected option's value. */
  value: T;
  /** Called with the newly selected value. */
  onChange: (value: T) => void;
  /** The choices, or groups of them (`{ group: "Vector", options: [...] }`). */
  options: readonly (SelectOption<T> | { group: string; options: readonly SelectOption<T>[] })[];
  /** Form field name, for a native form submit. */
  name?: string;
}

/** A labelled native select in the same frame as `TextField`: label, hint, message and sizes. */
export function Select<T extends string = string>({ value, onChange, options, name, ...field }: SelectProps<T>): ReactElement {
  const option = (o: SelectOption<T>) => (
    <option key={o.value} value={o.value} disabled={o.disabled}>
      {o.label}
    </option>
  );
  return (
    <Field {...field} boxClassName="rgl-textfield__box--select">
      {(control) => (
        <>
          <select {...control} name={name} value={value} onChange={(e) => onChange(e.target.value as T)}>
            {options.map((o) =>
              "group" in o ? (
                <optgroup key={o.group} label={o.group}>
                  {o.options.map(option)}
                </optgroup>
              ) : (
                option(o)
              ),
            )}
          </select>
          <ChevronDown className="rgl-textfield__chevron" size={16} aria-hidden="true" />
        </>
      )}
    </Field>
  );
}
