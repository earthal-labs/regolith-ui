import { Filter, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { guessLabelColumn } from "./useFeatureRows";
import { conditionsToFilter, filterableColumns, isNumericColumn, type FilterCondition } from "../catalog/filter";
import { renderPath } from "../catalog/render";
import { usePortolan } from "../context/PortolanContext";
import { EmptyState } from "../ui/Skeleton";

export interface FeatureFilterProps {
  /** Filter this collection. Without it, the person picks one of the visible vector collections. */
  collectionId?: string;
  className?: string;
}

const OP_LABELS: Record<FilterCondition["op"], string> = {
  "==": "is",
  "!=": "is not",
  contains: "contains",
  ">": "greater than",
  ">=": "at least",
  "<": "less than",
  "<=": "at most",
};

/** Build attribute filters ("STATE_NAME is Kansas", "ALAND greater than 1000000") from the catalog's column list. */
export function FeatureFilter({ collectionId, className }: FeatureFilterProps) {
  const { visible, getCollection, filters, setFilter } = usePortolan();
  const ids = useId();
  const vectorVisible = visible.filter((id) => {
    const c = getCollection(id);
    const kind = c ? renderPath(c).kind : "none";
    return (kind === "pmtiles" || kind === "geoparquet") && c!.columns.length > 0;
  });
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const target = collectionId ?? (picked && vectorVisible.includes(picked) ? picked : vectorVisible[vectorVisible.length - 1]);
  const collection = target ? getCollection(target) : undefined;
  const columns = useMemo(() => filterableColumns(collection?.columns ?? []), [collection]);

  const [byCollection, setByCollection] = useState<Record<string, { conditions: FilterCondition[]; match: "all" | "any" }>>({});
  const state = (target && byCollection[target]) || { conditions: [], match: "all" as const };
  const [column, setColumn] = useState("");
  const [op, setOp] = useState<FilterCondition["op"]>("==");
  const [value, setValue] = useState("");
  const defaultName = guessLabelColumn(columns.map((c) => c.name));
  const defaultColumn = columns.find((c) => c.name === defaultName) ?? columns[0];
  const col = columns.find((c) => c.name === column) ?? defaultColumn;
  const numeric = isNumericColumn(col);
  const ops: FilterCondition["op"][] = numeric ? ["==", "!=", ">", ">=", "<", "<="] : ["==", "!=", "contains"];

  useEffect(() => {
    if (!ops.includes(op)) setOp(ops[0]!);
  }, [numeric]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (next: { conditions: FilterCondition[]; match: "all" | "any" }) => {
    if (!target) return;
    setByCollection((b) => ({ ...b, [target]: next }));
    setFilter(target, conditionsToFilter(next.conditions, next.match));
  };

  if (!collection) {
    return (
      <div className={["rgl-panel rgl-filter", className].filter(Boolean).join(" ")}>
        <EmptyState compact icon={<Filter size={22} />} heading="Nothing to filter yet" headingLevel={3}>
          <p>Turn on a layer of points, lines or areas whose columns are published, then narrow it by its values.</p>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={["rgl-panel rgl-filter", className].filter(Boolean).join(" ")}>
      {!collectionId && vectorVisible.length > 1 ? (
        <div className="rgl-field rgl-field--block">
          <label htmlFor={`${ids}-layer`}>Layer</label>
          <select id={`${ids}-layer`} value={target} onChange={(e) => setPicked(e.target.value)}>
            {vectorVisible.map((id) => (
              <option key={id} value={id}>
                {getCollection(id)?.title ?? id}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="rgl-filter__target">{collection.title}</p>
      )}

      <form
        className="rgl-filter__form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!col || value.trim() === "") return;
          const v = numeric ? Number(value) : value.trim();
          if (numeric && !Number.isFinite(v)) return;
          update({ ...state, conditions: [...state.conditions, { column: col.name, op, value: v }] });
          setValue("");
        }}
      >
        <div className="rgl-field rgl-field--block">
          <label htmlFor={`${ids}-col`}>Column</label>
          <select
            id={`${ids}-col`}
            value={col?.name ?? ""}
            onChange={(e) => setColumn(e.target.value)}
            aria-describedby={col?.description ? `${ids}-coldesc` : undefined}
          >
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          {col?.description ? (
            <span id={`${ids}-coldesc`} className="rgl-filter__desc">
              {col.description}
            </span>
          ) : null}
        </div>
        <div className="rgl-filter__row">
          <div className="rgl-field rgl-field--block">
            <label htmlFor={`${ids}-op`}>Condition</label>
            <select id={`${ids}-op`} value={op} onChange={(e) => setOp(e.target.value as FilterCondition["op"])}>
              {ops.map((o) => (
                <option key={o} value={o}>
                  {OP_LABELS[o]}
                </option>
              ))}
            </select>
          </div>
          <div className="rgl-field rgl-field--block">
            <label htmlFor={`${ids}-value`}>Value</label>
            <input
              id={`${ids}-value`}
              type={numeric ? "number" : "text"}
              inputMode={numeric ? "decimal" : undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" className="rgl-button" disabled={!col || value.trim() === ""}>
          <span className="rgl-trim">Add condition</span>
        </button>
      </form>

      {state.conditions.length > 0 ? (
        <>
          {state.conditions.length > 1 ? (
            <fieldset className="rgl-filter__match">
              <legend>Show features that match</legend>
              {(["all", "any"] as const).map((m) => (
                <label key={m}>
                  <input type="radio" name={`${ids}-match`} checked={state.match === m} onChange={() => update({ ...state, match: m })} />{" "}
                  {m === "all" ? "all conditions" : "any condition"}
                </label>
              ))}
            </fieldset>
          ) : null}
          <ul className="rgl-chips" aria-label="Active conditions">
            {state.conditions.map((c, i) => {
              const text = `${c.column} ${OP_LABELS[c.op]} ${c.value}`;
              return (
                <li key={i} className="rgl-chip">
                  <span>{text}</span>
                  <button
                    type="button"
                    className="rgl-chip__remove"
                    aria-label={`Remove ${text}`}
                    onClick={() => update({ ...state, conditions: state.conditions.filter((_, j) => j !== i) })}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="rgl-button rgl-button--quiet" onClick={() => update({ conditions: [], match: state.match })}>
            Clear all
          </button>
        </>
      ) : filters[collection.id] ? null : (
        <p className="rgl-muted">Showing every feature.</p>
      )}
    </div>
  );
}
