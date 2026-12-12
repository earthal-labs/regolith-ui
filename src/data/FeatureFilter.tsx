import { PanelBox } from "../layout/Panel";
import { Filter } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { guessLabelColumn } from "./useFeatureRows";
import { conditionsToFilter, filterableColumns, isNumericColumn, type FilterCondition } from "../catalog/filter";
import { renderPath } from "../catalog/render";
import { usePortolan } from "../context/PortolanContext";
import { EmptyState } from "../ui/Skeleton";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { RadioGroup } from "../ui/Choice";
import { Select } from "../ui/Select";
import { TextField } from "../ui/TextField";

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
      <PanelBox className={["rgl-filter", className].filter(Boolean).join(" ")}>
        <EmptyState compact icon={<Filter size={22} />} heading="Nothing to filter" headingLevel={3}>
          <p>Turn on a layer with columns.</p>
        </EmptyState>
      </PanelBox>
    );
  }

  return (
    <PanelBox className={["rgl-filter", className].filter(Boolean).join(" ")}>
      {!collectionId && vectorVisible.length > 1 ? (
        <Select
          size="sm"
          label="Layer"
          value={target ?? ""}
          onChange={setPicked}
          options={vectorVisible.map((id) => ({ value: id, label: getCollection(id)?.title ?? id }))}
        />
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
        <Select
          size="sm"
          label="Column"
          value={col?.name ?? ""}
          onChange={setColumn}
          options={columns.map((c) => ({ value: c.name, label: c.name }))}
          hint={col?.description}
        />
        <div className="rgl-filter__row">
          <Select size="sm" label="Condition" value={op} onChange={setOp} options={ops.map((o) => ({ value: o, label: OP_LABELS[o] }))} />
          <TextField size="sm" label="Value" type={numeric ? "number" : "text"} inputMode={numeric ? "decimal" : undefined} value={value} onChange={setValue} />
        </div>
        <Button type="submit" disabled={!col || value.trim() === ""}>
          Add condition
        </Button>
      </form>

      {state.conditions.length > 0 ? (
        <>
          {state.conditions.length > 1 ? (
            <RadioGroup
              inline
              className="rgl-filter__match"
              label="Show features that match"
              value={state.match}
              onChange={(m) => update({ ...state, match: m })}
              options={[
                { value: "all", label: "all conditions" },
                { value: "any", label: "any condition" },
              ]}
            />
          ) : null}
          <ul className="rgl-filter__conditions" aria-label="Active conditions">
            {state.conditions.map((c, i) => {
              const text = `${c.column} ${OP_LABELS[c.op]} ${c.value}`;
              return (
                <li key={i}>
                  <Chip onRemove={() => update({ ...state, conditions: state.conditions.filter((_, j) => j !== i) })}>{text}</Chip>
                </li>
              );
            })}
          </ul>
          <Button variant="quiet" onClick={() => update({ conditions: [], match: state.match })}>
            Clear all
          </Button>
        </>
      ) : filters[collection.id] ? null : (
        <p className="rgl-muted">Showing every feature.</p>
      )}
    </PanelBox>
  );
}
