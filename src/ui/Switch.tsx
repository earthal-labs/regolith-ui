import type { ReactNode } from "react";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible label. Use `aria-label` instead when the label is elsewhere. */
  label?: ReactNode;
  "aria-label"?: string;
  "aria-describedby"?: string;
  disabled?: boolean;
  id?: string;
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
