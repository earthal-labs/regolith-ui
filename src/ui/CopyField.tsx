import { Check, Copy } from "lucide-react";
import { useId } from "react";
import { useCopy } from "./useCopy";

export interface CopyFieldProps {
  label: string;
  value: string;
  /** Hide the visible label (it stays for screen readers). */
  hideLabel?: boolean;
  className?: string;
}

/** A read-only value (a URL, a key) with a Copy button. Selecting the field selects the whole value. */
export function CopyField({ label, value, hideLabel, className }: CopyFieldProps) {
  const id = useId();
  const { copy: copyText, copied } = useCopy();
  const copy = () => copyText(value, label);
  return (
    <div className={["rgl-copy", className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={hideLabel ? "rgl-visually-hidden" : "rgl-copy__label"}>
        {label}
      </label>
      <div className="rgl-copy__row">
        <input id={id} type="text" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className={`rgl-button${copied ? " rgl-button--done" : ""}`} onClick={copy} aria-label={`Copy ${label}`}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          <span aria-hidden="true">Copy</span>
        </button>
      </div>
      <span role="status" className="rgl-visually-hidden">
        {copied ? `${label} copied` : ""}
      </span>
    </div>
  );
}
