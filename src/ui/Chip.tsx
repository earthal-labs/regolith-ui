import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "../i18n/I18n";

export interface ChipProps {
  /** The chip's text. */
  children: ReactNode;
  /** Small icon or avatar before the label. */
  icon?: ReactNode;
  /** Colour for meaning; "neutral" for plain tags. Default "neutral". */
  kind?: "neutral" | "brand" | "info" | "success" | "warning" | "error";
  /** With `onClick`: a toggle (aria-pressed) that shows a light fill when on. */
  selected?: boolean;
  /** Makes the chip a button (a filter you can toggle). */
  onClick?: () => void;
  /** Adds a remove button, named "Remove `<removeLabel>`". */
  onRemove?: () => void;
  /** What the remove button removes, for screen readers. Default the label when it's a string. */
  removeLabel?: string;
  /** "sm" or "md" (default). */
  size?: "sm" | "md";
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A compact label: a tag on a dataset card, a filter that's on, a status. Static, a toggle (`onClick`), or removable
 * (`onRemove`). Meaning never rests on colour alone.
 */
export function Chip({ children, icon, kind = "neutral", selected, onClick, onRemove, removeLabel, size = "md", className }: ChipProps) {
  const t = useT();
  const cls = [`rgl-tag rgl-tag--${kind} rgl-tag--${size}`, onClick ? "rgl-tag--toggle" : "", className].filter(Boolean).join(" ");
  const label = (
    <>
      {icon ? <span className="rgl-tag__icon">{icon}</span> : null}
      <span className="rgl-tag__label rgl-trim" title={typeof children === "string" && children.length > 24 ? children : undefined}>
        {children}
      </span>
    </>
  );
  const name = removeLabel ?? (typeof children === "string" ? children : "");
  return (
    <span className={cls} data-selected={selected || undefined}>
      {onClick ? (
        <button type="button" className="rgl-tag__button" aria-pressed={!!selected} onClick={onClick}>
          {label}
        </button>
      ) : (
        label
      )}
      {onRemove ? (
        <button type="button" className="rgl-tag__remove" aria-label={t("chip.remove", { name }).trim()} onClick={onRemove}>
          <X size={12} aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}
