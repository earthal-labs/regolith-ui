import { Check, Copy } from "lucide-react";
import { useId, useState } from "react";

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
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      (document.getElementById(id) as HTMLInputElement | null)?.select();
    }
  };
  return (
    <div className={["rgl-copy", className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={hideLabel ? "rgl-visually-hidden" : "rgl-copy__label"}>
        {label}
      </label>
      <div className="rgl-copy__row">
        <input id={id} type="text" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="rgl-button" onClick={copy} aria-label={`Copy ${label}`}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          <span aria-hidden="true">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <span role="status" className="rgl-visually-hidden">
        {copied ? `${label} copied` : ""}
      </span>
    </div>
  );
}
