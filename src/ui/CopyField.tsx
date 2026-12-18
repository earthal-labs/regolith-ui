import { useId } from "react";
import { CopyButton } from "./CopyButton";
import { useT } from "../i18n/I18n";

export interface CopyFieldProps {
  /** Visible label. */
  label: string;
  /** The text shown, read-only, and copied by the button. */
  value: string;
  /** Hide the visible label (it stays for screen readers). */
  hideLabel?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A read-only value (a URL, a key) with a Copy button. Selecting the field selects the whole value. */
export function CopyField({ label, value, hideLabel, className }: CopyFieldProps) {
  const t = useT();
  const id = useId();
  return (
    <div className={["rgl-copy", className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={hideLabel ? "rgl-visually-hidden" : "rgl-copy__label"}>
        {label}
      </label>
      <div className="rgl-copy__row">
        <input id={id} type="text" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <CopyButton value={value} what={label} aria-label={t("copy.what", { what: label })} />
      </div>
    </div>
  );
}
