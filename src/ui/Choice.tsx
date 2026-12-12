import { useId, type ReactElement, type ReactNode } from "react";

export interface CheckboxProps {
  /** The text beside the box. Clicking it toggles the box too. */
  label: ReactNode;
  /** Whether it is ticked. */
  checked: boolean;
  /** Called with the new state. */
  onChange: (checked: boolean) => void;
  /** A line under the label. */
  description?: ReactNode;
  /** Turn the control off. */
  disabled?: boolean;
  /** Form field name, for a native form submit. */
  name?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A labelled checkbox. The whole label is the target. */
export function Checkbox({ label, checked, onChange, description, disabled, name, className }: CheckboxProps): ReactElement {
  const descId = useId();
  return (
    <label className={["rgl-check", disabled ? "rgl-check--off" : null, className].filter(Boolean).join(" ")}>
      <input
        type="checkbox"
        name={name}
        checked={checked}
        disabled={disabled}
        aria-describedby={description ? descId : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="rgl-check__text">
        <span className="rgl-check__label">{label}</span>
        {description ? (
          <span id={descId} className="rgl-check__description">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export interface RadioOption<T extends string = string> {
  value: T;
  label: ReactNode;
  /** A line under the label (`cards` only), such as why the option is off. */
  description?: ReactNode;
  /** An icon before the label (`cards` only), in a round tile that takes the accent when the option is chosen. */
  media?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps<T extends string = string> {
  /** The group's legend. */
  label: ReactNode;
  /** The chosen value; undefined while it is not known yet (nothing is checked). */
  value: T | undefined;
  /** Called with the chosen option's value. */
  onChange: (value: T) => void;
  /** The choices: a value and a label each, with an optional description. */
  options: readonly RadioOption<T>[];
  /** Switch the whole group off (while its value loads, or when the reader may not change it). */
  disabled?: boolean;
  /** `list` (default): plain radio buttons. `cards`: each option a bordered card, filled when chosen. */
  variant?: "list" | "cards";
  /** Cards only: `sm` for a dialog's tighter cards. */
  size?: "sm" | "md";
  /** Lay the options out in a row (they wrap). */
  inline?: boolean;
  /** Hide the label visually; screen readers still announce it. */
  hideLabel?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** One choice from a few, as radio buttons in a fieldset. For two to four short options side by side, see `SegmentedControl`. */
export function RadioGroup<T extends string = string>({
  label,
  value,
  onChange,
  options,
  variant = "list",
  size = "md",
  inline,
  hideLabel,
  disabled,
  className,
}: RadioGroupProps<T>): ReactElement {
  const name = useId();
  const cards = variant === "cards";
  return (
    <fieldset
      className={["rgl-radiogroup", `rgl-radiogroup--${variant}`, inline ? "rgl-radiogroup--inline" : null, className].filter(Boolean).join(" ")}
      disabled={disabled}
    >
      <legend className={hideLabel ? "rgl-visually-hidden" : "rgl-radiogroup__legend"}>{label}</legend>
      <div className="rgl-radiogroup__options">
        {options.map((o) => {
          const on = o.value === value;
          const input = <input type="radio" name={name} value={o.value} checked={on} disabled={o.disabled} onChange={() => onChange(o.value)} />;
          return cards ? (
            <label
              key={o.value}
              className={["rgl-choice", size === "sm" ? "rgl-choice--compact" : null, on ? "rgl-choice--on" : null, o.disabled ? "rgl-choice--off" : null]
                .filter(Boolean)
                .join(" ")}
            >
              {input}
              {o.media ? (
                <span className="rgl-choice__icon" aria-hidden="true">
                  {o.media}
                </span>
              ) : null}
              <span className="rgl-choice__text">
                <span className="rgl-choice__label">{o.label}</span>
                {o.description ? <span className="rgl-choice__hint">{o.description}</span> : null}
              </span>
            </label>
          ) : (
            <label key={o.value} className={["rgl-check", o.disabled ? "rgl-check--off" : null].filter(Boolean).join(" ")}>
              {input}
              <span className="rgl-check__text">
                <span className="rgl-check__label">{o.label}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface CheckboxGroupProps<T extends string = string> {
  /** The group's legend. */
  label: ReactNode;
  /** The checked values. */
  value: readonly T[];
  /** Called with every ticked value, in the options' order. */
  onChange: (value: T[]) => void;
  /** The choices: a value and a label each. */
  options: readonly { value: T; label: ReactNode; disabled?: boolean }[];
  /** Turn the control off. */
  disabled?: boolean;
  /** Hide the label visually; screen readers still announce it. */
  hideLabel?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Several choices from a list (groups to share with, items to change), as checkboxes in a fieldset. */
export function CheckboxGroup<T extends string = string>({
  label,
  value,
  onChange,
  options,
  disabled,
  hideLabel,
  className,
}: CheckboxGroupProps<T>): ReactElement {
  return (
    <fieldset className={["rgl-radiogroup rgl-radiogroup--list", className].filter(Boolean).join(" ")} disabled={disabled}>
      <legend className={hideLabel ? "rgl-visually-hidden" : "rgl-radiogroup__legend"}>{label}</legend>
      <ul className="rgl-radiogroup__options rgl-radiogroup__options--list">
        {options.map((o) => (
          <li key={o.value}>
            <Checkbox
              label={o.label}
              disabled={o.disabled}
              checked={value.includes(o.value)}
              onChange={(on) => onChange(on ? [...value, o.value] : value.filter((v) => v !== o.value))}
            />
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
