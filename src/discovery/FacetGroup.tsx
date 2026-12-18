import { Button } from "../ui/Button";
import { Checkbox } from "../ui/Choice";
import { useId, useState, type ReactNode } from "react";
import { useT } from "../i18n/I18n";

export interface FacetGroupProps {
  /** The group's heading, such as "Topics". */
  title: string;
  /** The values to filter by, with how many datasets have each. */
  options: { value: string; count: number }[];
  /** The values that are on. */
  selected: string[];
  /** Called with a value when it is ticked or unticked. */
  onToggle: (value: string) => void;
  /** Show this many, then a "Show all" button. Default 6. Chosen options always show. */
  limit?: number;
  /** How a value reads, e.g. a licence id as its name. */
  format?: (value: string) => ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** One filter in a catalog's side panel: checkboxes with how many datasets each would leave. */
export function FacetGroup({ title, options, selected, onToggle, limit = 6, format, className }: FacetGroupProps) {
  const t = useT();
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
          const name = format ? format(o.value) : o.value;
          return (
            <li key={o.value}>
              <Checkbox
                className={["rgl-facet__option", on ? "rgl-facet__option--on" : null].filter(Boolean).join(" ")}
                checked={on}
                onChange={() => onToggle(o.value)}
                label={
                  <>
                    {/* A long name is cut with an ellipsis; the tooltip shows it whole. */}
                    <span className="rgl-facet__name" title={typeof name === "string" ? name : o.value}>
                      {name}
                    </span>
                    <span className="rgl-facet__count">
                      {o.count}
                      <span className="rgl-visually-hidden"> {t("facet.datasets", { count: o.count })}</span>
                    </span>
                  </>
                }
              />
            </li>
          );
        })}
      </ul>
      {hidden > 0 || all ? (
        <Button variant="link" size="sm" className="rgl-facet__more" aria-controls={id} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("facet.fewer") : t("facet.all", { count: options.length })}
        </Button>
      ) : null}
    </fieldset>
  );
}
