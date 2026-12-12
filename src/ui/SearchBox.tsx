import { Search } from "lucide-react";
import type { ReactElement } from "react";
import { TextField, type FieldSize } from "./TextField";

export interface SearchBoxProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Hide the visible label (screen readers keep it). Default true: the icon and placeholder say what it is. */
  hideLabel?: boolean;
  /** `md` (default), `sm` in tool panels, `lg` in page toolbars. */
  size?: FieldSize;
  /** `hero`: the large round search on a page's dark band (it ignores `size`). */
  variant?: "default" | "hero";
  className?: string;
}

/** A search field: a `TextField` of type search with a magnifier in front. */
export function SearchBox({ label, value, onChange, placeholder, hideLabel = true, size, variant = "default", className }: SearchBoxProps): ReactElement {
  return (
    <TextField
      className={["rgl-search", variant === "hero" ? "rgl-search--hero" : null, className].filter(Boolean).join(" ")}
      type="search"
      label={label}
      hideLabel={hideLabel}
      size={size}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      prefix={<Search size={variant === "hero" ? 20 : 16} aria-hidden="true" />}
    />
  );
}
