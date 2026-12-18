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
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

export interface FeatureFilterProps {
  /** Filter this collection. Without it, the person picks one of the visible vector collections. */
  collectionId?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const OP_LABELS: Record<FilterCondition["op"], MessageKey> = {
  "==": "filter.is",
  "!=": "filter.isNot",
  contains: "filter.contains",
  ">": "filter.gt",
  ">=": "filter.gte",
  "<": "filter.lt",
  "<=": "filter.lte",
};

/** Build attribute filters ("STATE_NAME is Kansas", "ALAND greater than 1000000") from the catalog's column list. */
export function FeatureFilter({ collectionId, className }: FeatureFilterProps) {
  const t = useT();
  const { visible, getCollection, setFilter } = usePortolan();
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
        <EmptyState compact icon={<Filter size={22} />} heading={t("filter.nothing")} headingLevel={3} />
      </PanelBox>
    );
  }

  return (
    <PanelBox className={["rgl-filter", className].filter(Boolean).join(" ")}>
      {!collectionId && vectorVisible.length > 1 ? (
        <Select
          size="sm"
          label={t("filter.layer")}
          value={target ?? ""}
          onChange={setPicked}
          options={vectorVisible.map((id) => ({ value: id, label: getCollection(id)?.title ?? id }))}
        />
      ) : null}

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
          label={t("chart.column")}
          value={col?.name ?? ""}
          onChange={setColumn}
          options={columns.map((c) => ({ value: c.name, label: c.title?.trim() || c.name }))}
        />
        <div className="rgl-filter__row">
          <Select size="sm" label={t("filter.condition")} value={op} onChange={setOp} options={ops.map((o) => ({ value: o, label: t(OP_LABELS[o]) }))} />
          <TextField
            size="sm"
            label={t("filter.value")}
            type={numeric ? "number" : "text"}
            inputMode={numeric ? "decimal" : undefined}
            value={value}
            onChange={setValue}
          />
        </div>
        <Button type="submit" disabled={!col || value.trim() === ""}>
          {t("filter.add")}
        </Button>
      </form>

      {state.conditions.length > 0 ? (
        <>
          {state.conditions.length > 1 ? (
            <RadioGroup
              inline
              className="rgl-filter__match"
              label={t("filter.match")}
              value={state.match}
              onChange={(m) => update({ ...state, match: m })}
              options={[
                { value: "all", label: t("filter.all") },
                { value: "any", label: t("filter.any") },
              ]}
            />
          ) : null}
          <ul className="rgl-filter__conditions" aria-label={t("filter.active")}>
            {state.conditions.map((c, i) => {
              const text = `${c.column} ${t(OP_LABELS[c.op])} ${c.value}`;
              return (
                <li key={i}>
                  <Chip onRemove={() => update({ ...state, conditions: state.conditions.filter((_, j) => j !== i) })}>{text}</Chip>
                </li>
              );
            })}
          </ul>
          <Button variant="quiet" onClick={() => update({ conditions: [], match: state.match })}>
            {t("filter.clearAll")}
          </Button>
        </>
      ) : null}
    </PanelBox>
  );
}
