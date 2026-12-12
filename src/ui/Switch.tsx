import type { ReactNode } from "react";

export interface SwitchProps {
  /** Whether it is on. */
  checked: boolean;
  /** Called with the new state. */
  onChange: (checked: boolean) => void;
  /** Visible label. Use `aria-label` instead when the label is elsewhere. */
  label?: ReactNode;
  /** Its name for screen readers when no visible label sits beside it. */
  "aria-label"?: string;
  /** The id of text that explains it further. */
  "aria-describedby"?: string;
  /** Turn the control off. */
  disabled?: boolean;
  /** An id, so a `<label htmlFor>` beside it can name it. */
  id?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** An on/off switch (role="switch"): for settings that take effect at once, like showing a layer. */
export function Switch({ checked, onChange, label, disabled, id, className, ...aria }: SwitchProps) {
  const button = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={aria["aria-label"]}
      aria-describedby={aria["aria-describedby"]}
      disabled={disabled}
      className={["rgl-switch", className].filter(Boolean).join(" ")}
      onClick={() => onChange(!checked)}
    >
      <span className="rgl-switch__track" aria-hidden="true">
        <span className="rgl-switch__thumb" />
      </span>
    </button>
  );
  if (!label) return button;
  return (
    <label className="rgl-switch-label">
      {button}
      <span>{label}</span>
    </label>
  );
}
