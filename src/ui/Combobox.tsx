import { Search } from "lucide-react";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import { useT } from "../i18n/I18n";

export interface ComboboxOption {
  key: string;
  title: ReactNode;
  detail?: ReactNode;
}

export interface ComboboxProps {
  /** Visible label. */
  label: string;
  /** Hint text in the empty box. */
  placeholder?: string;
  /** Turn the control off. */
  disabled?: boolean;
  /** The text in the box. */
  query: string;
  /** Called on every keystroke; look up options for the new text. */
  onQueryChange: (query: string) => void;
  /** The matches to list under the box. */
  options: ComboboxOption[];
  /** Called with the index of the chosen option. */
  onChoose: (index: number) => void;
  /** Shown as the only row when there are no options: e.g. "Searching…" or "No matches". */
  emptyText?: ReactNode;
  /** Announced and shown nowhere else, e.g. "3 results". Defaults to a count of options. */
  statusText?: string;
  /** A quiet line under the options, e.g. data attribution. */
  footer?: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A text box with a list of suggestions (the WAI-ARIA combobox pattern): arrow keys move through the options,
 * Enter picks one, Escape closes the list and then clears the box. The caller filters or fetches the options.
 */
export function Combobox({
  label,
  placeholder,
  disabled,
  query,
  onQueryChange,
  options,
  onChoose,
  emptyText: emptyTextGiven,
  statusText,
  footer,
  className,
}: ComboboxProps): ReactElement {
  const t = useT();
  const emptyText = emptyTextGiven ?? t("combobox.empty");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const expanded = open && query.trim() !== "";
  const listId = `${id}-list`;

  const choose = (i: number) => {
    setOpen(false);
    setActive(-1);
    onChoose(i);
  };

  return (
    <div className={["rgl-fsearch", className].filter(Boolean).join(" ")}>
      <label htmlFor={`${id}-input`} className="rgl-fsearch__label">
        {label}
      </label>
      <div className="rgl-fsearch__box">
        <Search size={16} aria-hidden="true" className="rgl-fsearch__icon" />
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={expanded && active >= 0 ? `${id}-opt-${active}` : undefined}
          placeholder={placeholder}
          disabled={disabled}
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(options.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Enter" && expanded && options.length > 0) {
              e.preventDefault();
              choose(active >= 0 ? active : 0);
            } else if (e.key === "Escape") {
              if (expanded) setOpen(false);
              else onQueryChange("");
            }
          }}
        />
      </div>
      <div className="rgl-fsearch__popup" hidden={!expanded}>
        <ul id={listId} role="listbox" aria-label={label} className="rgl-fsearch__list">
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className="rgl-fsearch__option"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              onMouseMove={() => setActive(i)}
            >
              <span className="rgl-fsearch__title">{o.title}</span>
              {o.detail != null && o.detail !== "" ? <span className="rgl-fsearch__detail">{o.detail}</span> : null}
            </li>
          ))}
          {options.length === 0 ? (
            <li role="option" aria-selected={false} aria-disabled="true" className="rgl-fsearch__empty">
              {emptyText}
            </li>
          ) : null}
        </ul>
        {footer ? <p className="rgl-fsearch__footer">{footer}</p> : null}
      </div>
      <span className="rgl-visually-hidden" role="status">
        {expanded ? (statusText ?? `${options.length} result${options.length === 1 ? "" : "s"}`) : ""}
      </span>
    </div>
  );
}
