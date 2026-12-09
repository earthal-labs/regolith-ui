import { useId, useState, type ReactNode } from "react";

export interface FacetGroupProps {
  title: string;
  options: { value: string; count: number }[];
  selected: string[];
  onToggle: (value: string) => void;
  /** Show this many, then a "Show all" button. Default 6. Chosen options always show. */
  limit?: number;
  /** How a value reads, e.g. a licence id as its name. */
  format?: (value: string) => ReactNode;
  className?: string;
}

/** One filter in a catalog's side panel: checkboxes with how many datasets each would leave. */
export function FacetGroup({ title, options, selected, onToggle, limit = 6, format, className }: FacetGroupProps) {
  const [all, setAll] = useState(false);
  const id = useId();
  const shown = all ? options : options.filter((o, i) => i < limit || selected.includes(o.value));
  const hidden = options.length - shown.length;
  return (
    <fieldset className={["rgl-facet", className].filter(Boolean).join(" ")}>
      <legend className="rgl-facet__title">{title}</legend>
      <ul className="rgl-facet__list" id={id}>
        {shown.map((o) => {
          const on = selected.includes(o.value);
          return (
            <li key={o.value}>
              <label className="rgl-facet__option" data-on={on || undefined}>
                <input type="checkbox" checked={on} onChange={() => onToggle(o.value)} />
                <span className="rgl-facet__name">{format ? format(o.value) : o.value}</span>
                <span className="rgl-facet__count">
                  {o.count}
                  <span className="rgl-visually-hidden"> datasets</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {hidden > 0 || all ? (
        <button type="button" className="rgl-facet__more" aria-controls={id} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${options.length}`}
        </button>
      ) : null}
    </fieldset>
  );
}
