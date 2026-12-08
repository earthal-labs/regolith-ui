import { Search } from "lucide-react";
import { useId } from "react";

export interface SearchBoxProps {
  /** Accessible name (also the visible label unless hideLabel). */
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Hide the visible label (it stays for screen readers). Default true. */
  hideLabel?: boolean;
  className?: string;
}

/** A search field with a magnifier icon. */
export function SearchBox({ label, value, onChange, placeholder, hideLabel = true, className }: SearchBoxProps) {
  const id = useId();
  return (
    <div className={["rgl-search", className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={hideLabel ? "rgl-visually-hidden" : "rgl-search__label"}>
        {label}
      </label>
      <div className="rgl-search__box">
        <Search size={16} aria-hidden="true" className="rgl-search__icon" />
        <input id={id} type="search" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}
