import { NumberField } from "../ui/NumberField";
import { Slider } from "../ui/Slider";
import { SwatchPicker } from "../ui/SwatchPicker";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { formatNumber } from "../catalog/legend";
import {
  classBreaks,
  classColors,
  cleanSymbology,
  histogram,
  MAX_CATEGORIES,
  MAX_CLASSES,
  MIN_CLASSES,
  OTHER_COLOR,
  PANEL_RAMPS,
  rampColorAt,
  rampGradient,
  rasterSymbologyRamp,
  stretchRange,
  uniqueCategories,
  valueStats,
  type ClassMethod,
  type StretchMethod,
  type Symbology,
  type ValueStats,
  type WindSymbology,
} from "../catalog/symbology";
import type { SymbologyField, SymbologyTarget } from "../catalog/symbologyTarget";
import { usePortolan } from "../context/PortolanContext";
import { renderPath } from "../catalog/render";
import { windOf } from "../catalog/wind";
import { animationOf } from "../catalog/zoom";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Spinner } from "../ui/Spinner";
import { Switch } from "../ui/Switch";
import { CopyButton } from "../ui/CopyButton";
import { useOptionalPortal, usePortal, usePortalQuery } from "../portal/PortalContext";
import { canEditItem } from "../portal/privileges";
import { styleFromMap } from "../catalog/saveStyle";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { TextField } from "../ui/TextField";
import { Select } from "../ui/Select";
import { ColorInput } from "../ui/ColorInput";
import { Notice } from "../layout/feedback";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

export interface SymbologyPanelProps {
  /** The collection to restyle. It must be on the map: the layer tells the panel what it can draw. */
  collectionId: string;
  /** Show "Copy style" for publishing the result as the collection's `regolith:symbology`. Default true. */
  copy?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const METHOD_LABELS: Record<ClassMethod, MessageKey> = {
  jenks: "method.jenks",
  equal: "method.equal",
  quantile: "method.quantile",
  stddev: "method.stddev",
  manual: "method.manual",
};
const STRETCH_LABELS: Record<StretchMethod, MessageKey> = {
  minmax: "stretch.minmax",
  percent: "stretch.percent",
  stddev: "stretch.stddev",
  custom: "stretch.custom",
};
const RAMP_LABELS: Record<string, MessageKey> = {
  viridis: "ramp.viridis",
  blues: "ramp.blues",
  greens: "ramp.greens",
  reds: "ramp.reds",
  ylorrd: "ramp.ylorrd",
  ylgnbu: "ramp.ylgnbu",
  magma: "ramp.magma",
  inferno: "ramp.inferno",
  rdylbu_r: "ramp.rdylbu_r",
  rdbu_r: "ramp.rdbu_r",
  spectral_r: "ramp.spectral_r",
  coolwarm: "ramp.coolwarm",
  turbo: "ramp.turbo",
  greys: "ramp.greys",
};
const DEFAULT_COLOR = "#3b6fb6";

type Loaded =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; values: unknown[]; stats?: ValueStats; scope: "all" | "view" };

/**
 * Change how a layer is drawn, like the Styles pane of a web GIS: colour vector features by a field (one colour, unique
 * values, class breaks or a continuous ramp), stretch or classify a raster, and colour wind streaks by speed or by
 * another layer such as temperature. Changes show on the map at once and last for the session; Reset goes back to the
 * catalog's style. "Copy style" gives the JSON to publish as the collection's `regolith:symbology`.
 */
export function SymbologyPanel({ collectionId, copy = true, className }: SymbologyPanelProps): ReactElement {
  const t = useT();
  const { symbologyTargets, symbology, symbologyFor, setSymbology, visible, titleOf } = usePortolan();
  const target = symbologyTargets[collectionId];
  const on = visible.includes(collectionId);
  const current = symbologyFor(collectionId);
  const changed = symbology[collectionId] !== undefined;

  let body: ReactElement;
  if (!on) body = <p className="rgl-muted">{t("sym.turnTheLayerOn")}</p>;
  else if (!target)
    body = (
      <p className="rgl-muted" role="status">
        {t("sym.thisLayerIsDrawn")}
      </p>
    );
  else if (target.kind === "vector") body = <VectorOptions id={collectionId} target={target} sym={current} set={(s) => setSymbology(collectionId, s)} />;
  else if (target.kind === "raster") body = <RasterOptions id={collectionId} target={target} sym={current} set={(s) => setSymbology(collectionId, s)} />;
  else body = <WindOptions id={collectionId} target={target} sym={current} set={(s) => setSymbology(collectionId, s)} />;

  return (
    <div className={["rgl-symbology", className].filter(Boolean).join(" ")} aria-label={t("sym.for", { name: titleOf(collectionId) })} role="group">
      {body}
      {target && on ? <Footer id={collectionId} sym={current} changed={changed} copy={copy} onReset={() => setSymbology(collectionId, null)} /> : null}
    </div>
  );
}

function Footer({ id, sym, changed, copy, onReset }: { id: string; sym: Symbology | undefined; changed: boolean; copy: boolean; onReset: () => void }) {
  const t = useT();
  const portal = useOptionalPortal();
  // With a portal that saves styles, Save replaces Copy style for the people who may use it (SaveStyle decides).
  const canSave = !!portal?.adapter.saveItemStyle && !!portal.self;
  return (
    <div className="rgl-symbology__footer">
      <Button onClick={onReset} disabled={!changed}>
        {t("sym.reset")}
      </Button>
      {portal ? <SaveStyle id={id} sym={sym} /> : null}
      {copy && !canSave ? (
        <CopyButton variant="quiet" disabled={!sym} value={() => JSON.stringify({ "regolith:symbology": cleanSymbology(sym!) }, null, 2)} what={t("sym.style")}>
          {t("sym.copyStyle")}
        </CopyButton>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Shared controls

function NumberFieldSm({ label, value, onCommit, invalid }: { label: string; value: number | undefined; onCommit: (v: number) => void; invalid?: string }) {
  return <NumberField size="sm" className="rgl-symbology__number" label={label} value={value} status={invalid ? "invalid" : "idle"} onCommit={onCommit} />;
}

/** Colour ramps as a radio group of swatches, with Reverse. */
function RampPicker({
  colormap,
  reverse,
  onChange,
}: {
  colormap: string | undefined;
  reverse: boolean | undefined;
  onChange: (c: string, r: boolean) => void;
}) {
  const t = useT();
  const ramps = colormap && !PANEL_RAMPS.includes(colormap) ? [colormap, ...PANEL_RAMPS] : PANEL_RAMPS;
  return (
    <SwatchPicker
      className="rgl-symbology__ramps"
      shape="bar"
      label={t("sym.colours")}
      value={colormap ?? "viridis"}
      onChange={(r) => onChange(r, !!reverse)}
      options={ramps.map((r) => ({ value: r, label: RAMP_LABELS[r] ? t(RAMP_LABELS[r]!) : r, swatch: rampGradient(r, reverse) }))}
    >
      <Switch label={t("sym.reverse")} checked={!!reverse} onChange={(v) => onChange(colormap ?? "viridis", v)} className="rgl-symbology__reverse" />
    </SwatchPicker>
  );
}

/** A histogram of the values, coloured as they will be drawn, with the class breaks or stretch ends marked. */
function Histogram({ stats, colorAt, marks, unit }: { stats: ValueStats; colorAt: (v: number) => string; marks: number[]; unit?: string }) {
  const bins = useMemo(() => histogram(stats.sorted, stats.min, stats.max, 40), [stats]);
  const top = Math.max(1, ...bins);
  const span = stats.max - stats.min || 1;
  const W = 240;
  const H = 56;
  const bw = W / bins.length;
  const u = unit ? ` ${unit}` : "";
  return (
    <figure className="rgl-symbology__histogram">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {bins.map((n, i) => {
          const h = n ? Math.max(1.5, (n / top) * (H - 4)) : 0;
          return <rect key={i} x={i * bw + 0.5} y={H - h} width={bw - 1} height={h} fill={colorAt(stats.min + ((i + 0.5) / bins.length) * span)} />;
        })}
        {marks
          .filter((m) => m > stats.min && m < stats.max)
          .map((m, i) => {
            const x = ((m - stats.min) / span) * W;
            return <line key={i} x1={x} x2={x} y1={0} y2={H} className="rgl-symbology__mark" />;
          })}
      </svg>
      <figcaption className="rgl-symbology__range">
        <span>
          {formatNumber(stats.min)}
          {u}
        </span>
        <span>
          {formatNumber(stats.max)}
          {u}
        </span>
      </figcaption>
    </figure>
  );
}

const hex = (rgb: [number, number, number]) => `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`;

/** Class rows: a colour each and the editable upper bound of every class but the last. */
function ClassTable({
  breaks,
  colors,
  stats,
  onBreaks,
  onColors,
}: {
  breaks: number[];
  colors: string[];
  stats?: ValueStats;
  onBreaks: (b: number[]) => void;
  onColors: (c: string[]) => void;
}) {
  const t = useT();
  const [problem, setProblem] = useState<string | null>(null);
  const setBreak = (i: number, v: number) => {
    const next = breaks.map((b, j) => (j === i ? v : b));
    if (next.some((b, j) => j > 0 && b <= next[j - 1]!)) {
      setProblem(t("sym.breakOrder"));
      return;
    }
    setProblem(null);
    onBreaks(next);
  };
  return (
    <div className="rgl-symbology__classes">
      <table>
        <caption className="rgl-visually-hidden">{t("sym.classes")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("sym.colour")}</th>
            <th scope="col">{t("sym.from")}</th>
            <th scope="col">{t("sym.upTo")}</th>
          </tr>
        </thead>
        <tbody>
          {colors.map((c, i) => (
            <tr key={i}>
              <td>
                <ColorInput
                  swatchOnly
                  label={t("sym.classColour", { n: i + 1 })}
                  value={c}
                  onChange={(v) => onColors(colors.map((x, j) => (j === i ? v : x)))}
                />
              </td>
              <td className="rgl-symbology__from">{i === 0 ? (stats ? formatNumber(stats.min) : t("sym.lowest")) : formatNumber(breaks[i - 1])}</td>
              <td>
                {i < breaks.length ? (
                  <BreakInput value={breaks[i]!} label={t("sym.classUpper", { n: i + 1 })} onCommit={(v) => setBreak(i, v)} />
                ) : (
                  <span className="rgl-symbology__from">{stats ? formatNumber(stats.max) : t("sym.highest")}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {problem ? (
        <p className="rgl-symbology__problem" role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

function BreakInput({ value, label, onCommit }: { value: number; label: string; onCommit: (v: number) => void }) {
  return <NumberField size="sm" hideLabel className="rgl-symbology__break" label={label} value={value} onCommit={onCommit} />;
}

/** Method and class count, then the class table. */
function ClassifiedControls({ sym, stats, set, methods }: { sym: Symbology; stats?: ValueStats; set: (s: Symbology) => void; methods: ClassMethod[] }) {
  const t = useT();
  const breaks = sym.breaks ?? [];
  const k = breaks.length + 1;
  const method = sym.method ?? "manual";
  const reclass = (m: ClassMethod, classes: number) => {
    if (!stats) return;
    const b = classBreaks(stats, m, classes, breaks);
    set({ ...sym, method: m, breaks: b, colors: undefined });
  };
  const colors = classColors(sym, k);
  return (
    <>
      <div className="rgl-symbology__row">
        <Select
          size="sm"
          label={t("sym.method")}
          value={method}
          options={methods.map((m) => ({ value: m, label: t(METHOD_LABELS[m]) }))}
          onChange={(m) => (m === "manual" ? set({ ...sym, method: m }) : reclass(m, k))}
        />
        <Select
          size="sm"
          label={t("sym.classes")}
          value={String(k)}
          options={Array.from({ length: MAX_CLASSES - MIN_CLASSES + 1 }, (_, i) => ({ value: String(i + MIN_CLASSES), label: String(i + MIN_CLASSES) }))}
          onChange={(v) => reclass(method === "manual" ? "equal" : method, Number(v))}
        />
      </div>
      <RampPicker colormap={sym.colormap} reverse={sym.reverse} onChange={(c, r) => set({ ...sym, colormap: c, reverse: r, colors: undefined })} />
      <ClassTable
        breaks={breaks}
        colors={colors}
        stats={stats}
        onBreaks={(b) => set({ ...sym, method: "manual", breaks: b })}
        onColors={(c) => set({ ...sym, colors: c })}
      />
      {stats && classBreaks(stats, method, k, breaks).length + 1 < k && method !== "manual" ? (
        <p className="rgl-muted">Too few values for {k} classes.</p>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Vector

function useValues(target: Extract<SymbologyTarget, { kind: "vector" }>, field: string | undefined, nonce: number): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: "idle" });
  useEffect(() => {
    if (!field) {
      setLoaded({ state: "idle" });
      return;
    }
    let live = true;
    setLoaded({ state: "loading" });
    target
      .values(field)
      .then(({ values, scope }) => live && setLoaded({ state: "ready", values, stats: valueStats(values), scope }))
      .catch((e: unknown) => live && setLoaded({ state: "error", message: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
    // target.values reads live data; re-run when the field or a refresh asks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, nonce]);
  return loaded;
}

const fieldLabel = (f: SymbologyField) => (f.title ?? f.name) + (f.unit ? ` (${f.unit})` : "");

/** A first symbology for a field: a ramp over a number, unique values for text. */
function startFor(field: SymbologyField, loaded: Extract<Loaded, { state: "ready" }>, previous?: Symbology): Symbology {
  const size = previous?.size;
  if (field.type === "number" && loaded.stats) {
    const s = loaded.stats;
    return {
      type: "continuous",
      field: field.name,
      colormap: previous?.colormap ?? "viridis",
      reverse: previous?.reverse,
      min: s.min,
      max: s.max > s.min ? s.max : s.min + 1,
      size,
    };
  }
  return { type: "unique", field: field.name, categories: uniqueCategories(loaded.values), size };
}

function VectorOptions({
  target,
  sym: saved,
  set,
}: {
  id: string;
  target: Extract<SymbologyTarget, { kind: "vector" }>;
  sym: Symbology | undefined;
  set: (s: Symbology) => void;
}) {
  const t = useT();
  // A saved style naming a field the layer no longer has isn't drawn (see useVectorSymbology), so don't show it as chosen.
  const stale = saved && saved.type !== "single" && saved.field && !target.fields.some((f) => f.name === saved.field) ? saved.field : undefined;
  const sym = stale ? undefined : saved;
  const [nonce, setNonce] = useState(0);
  const field = sym && sym.type !== "single" ? target.fields.find((f) => f.name === sym.field) : undefined;
  const loaded = useValues(target, field?.name, nonce);
  const [pending, setPending] = useState<string | null>(null);
  const pendingLoaded = useValues(target, pending ?? undefined, nonce);

  // Choosing a field waits for its values, then starts a sensible style for them.
  useEffect(() => {
    if (!pending || pendingLoaded.state !== "ready") return;
    const f = target.fields.find((x) => x.name === pending);
    if (f) set(startFor(f, pendingLoaded, sym));
    setPending(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, pendingLoaded]);

  const by = pending ?? (sym === undefined ? "" : sym.type === "single" ? "@single" : (sym.field ?? ""));
  const stats = loaded.state === "ready" ? loaded.stats : undefined;
  const values = loaded.state === "ready" ? loaded.values : [];
  const points = target.geometry.includes("point");
  const lines = target.geometry.includes("line") && !target.geometry.includes("polygon");

  const setType = (type: Symbology["type"]) => {
    if (!sym || !field) return;
    if (type === "unique") set({ ...sym, type, categories: uniqueCategories(values) });
    else if (type === "continuous" && stats) set({ ...sym, type, min: stats.min, max: stats.max > stats.min ? stats.max : stats.min + 1 });
    else if (type === "classified" && stats) set({ ...sym, type, method: "jenks", breaks: classBreaks(stats, "jenks", 5), colors: undefined });
  };

  return (
    <>
      <Select
        size="sm"
        label={t("sym.colourBy")}
        value={by}
        onChange={(v) => {
          if (v === "@single") set({ type: "single", color: sym?.color ?? DEFAULT_COLOR, size: sym?.size });
          else if (v) setPending(v);
        }}
        options={[
          ...(sym === undefined ? [{ value: "", label: t("sym.theLayersOwnStyle") }] : []),
          { value: "@single", label: t("sym.oneColour") },
          ...(target.fields.length ? [{ group: t("sym.fields"), options: target.fields.map((f) => ({ value: f.name, label: fieldLabel(f) })) }] : []),
        ]}
      />

      {stale ? <p className="rgl-muted">The saved field &ldquo;{stale}&rdquo; is gone; showing the default style.</p> : null}
      {pending || loaded.state === "loading" ? (
        <p className="rgl-muted rgl-symbology__loading" role="status">
          <Spinner size="sm" /> Reading values…
        </p>
      ) : null}
      {loaded.state === "error" ? (
        <p className="rgl-symbology__problem" role="alert">
          Couldn&rsquo;t read the values: {loaded.message}
        </p>
      ) : null}

      {sym?.type === "single" ? (
        <ColorInput size="sm" label={t("sym.colour")} value={sym.color ?? DEFAULT_COLOR} onChange={(color) => set({ ...sym, color })} />
      ) : null}

      {sym && field && !pending && loaded.state === "ready" ? (
        <>
          {field.type === "number" && !stats ? <p className="rgl-muted">{t("sym.noNumbersInThis")}</p> : null}
          {field.type === "number" && stats ? (
            <SegmentedControl
              label={t("sym.drawingStyle")}
              value={sym.type === "classified" ? "classified" : sym.type === "unique" ? "unique" : "continuous"}
              options={[
                { value: "continuous", label: t("sym.continuous") },
                { value: "classified", label: t("sym.classes") },
                { value: "unique", label: t("sym.eachValue") },
              ]}
              onChange={setType}
            />
          ) : null}
          {loaded.scope === "view" ? (
            <p className="rgl-muted rgl-symbology__scope">
              {t("sym.fromThisView")}{" "}
              <Button variant="quiet" onClick={() => setNonce((n) => n + 1)}>
                {t("sym.readAgain")}
              </Button>
            </p>
          ) : null}
          {stats && (sym.type === "continuous" || sym.type === "classified") ? (
            <Histogram
              stats={stats}
              unit={field.unit}
              marks={sym.type === "classified" ? (sym.breaks ?? []) : [sym.min ?? stats.min, sym.max ?? stats.max]}
              colorAt={(v) => hex(rampColorAt(rasterSymbologyRamp({ colormap: "viridis", min: stats.min, max: stats.max }, sym), v))}
            />
          ) : null}
          {sym.type === "continuous" && stats ? (
            <>
              <div className="rgl-symbology__row">
                <NumberFieldSm
                  label={t("sym.from")}
                  value={sym.min}
                  onCommit={(v) => set({ ...sym, min: v, max: Math.max(sym.max ?? v + 1, v + Number.EPSILON) })}
                />
                <NumberFieldSm label={t("sym.to")} value={sym.max} onCommit={(v) => v > (sym.min ?? -Infinity) && set({ ...sym, max: v })} />
              </div>
              <RampPicker colormap={sym.colormap} reverse={sym.reverse} onChange={(c, r) => set({ ...sym, colormap: c, reverse: r })} />
            </>
          ) : null}
          {sym.type === "classified" ? (
            <ClassifiedControls sym={sym} stats={stats} set={set} methods={["jenks", "equal", "quantile", "stddev", "manual"]} />
          ) : null}
          {sym.type === "unique" ? <UniqueControls sym={sym} values={values} set={set} /> : null}
        </>
      ) : null}

      {sym && (points || lines) ? (
        <SizeSlider
          label={points ? t("sym.pointSize") : t("sym.lineWidth")}
          value={sym.size ?? (points ? 4 : 1.5)}
          onChange={(v) => set({ ...sym, size: v })}
        />
      ) : null}
    </>
  );
}

function UniqueControls({ sym, values, set }: { sym: Symbology; values: unknown[]; set: (s: Symbology) => void }) {
  const t = useT();
  const cats = sym.categories ?? [];
  const distinct = useMemo(() => new Set(values.filter((v) => v !== null && v !== undefined && v !== "").map(String)).size, [values]);
  const rest = Math.max(0, distinct - cats.length);
  return (
    <div className="rgl-symbology__unique">
      {cats.length === 0 ? <p className="rgl-muted">{t("sym.noValuesToList")}</p> : null}
      <ul>
        {cats.map((c, i) => (
          <li key={c.value}>
            <ColorInput
              swatchOnly
              label={t("sym.colourFor", { value: String(c.label ?? c.value) })}
              value={c.color}
              onChange={(v) => set({ ...sym, categories: cats.map((x, j) => (j === i ? { ...x, color: v } : x)) })}
            />
            <span>{c.label ?? c.value}</span>
          </li>
        ))}
        <li>
          <ColorInput swatchOnly label={t("sym.colourForOtherValues")} value={sym.other ?? OTHER_COLOR} onChange={(other) => set({ ...sym, other })} />
          <span>
            {rest > 0 ? t("sym.otherMore", { n: rest }) : t("legend.other")}
            {cats.length >= MAX_CATEGORIES ? <span className="rgl-muted"> · {t("sym.mostCommon", { n: MAX_CATEGORIES })}</span> : null}
          </span>
        </li>
      </ul>
    </div>
  );
}

function SizeSlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return <Slider className="rgl-symbology__size" label={label} min={0.5} max={16} step={0.5} value={value} format={(v) => `${v} px`} onChange={onChange} />;
}

// ---------------------------------------------------------------------------------------------------------------------
// Raster

function useRasterStats(target: Extract<SymbologyTarget, { kind: "raster" }>, nonce: number): { stats?: ValueStats; loading: boolean; error?: string } {
  const [state, setState] = useState<{ stats?: ValueStats; loading: boolean; error?: string }>({ loading: true });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    target
      .values()
      .then((v) => live && setState({ stats: valueStats(v), loading: false }))
      .catch((e: unknown) => live && setState({ loading: false, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
  }, [target, nonce]);
  return state;
}

/** The stats a raster's catalog range implies, for when its pixels can't be read: an even spread from min to max. */
function rangeStats(min: number, max: number): ValueStats {
  const sorted = Array.from({ length: 101 }, (_, i) => min + ((max - min) * i) / 100);
  return { count: sorted.length, min, max, mean: (min + max) / 2, std: (max - min) / Math.sqrt(12), sorted };
}

function RasterControls({
  base,
  stats,
  sym,
  set,
  methods,
}: {
  base: { min: number; max: number; colormap: string; unit?: string };
  stats: ValueStats;
  sym: Symbology | undefined;
  set: (s: Symbology) => void;
  methods: { stretch: StretchMethod[]; classes: ClassMethod[] };
}) {
  const t = useT();
  const current: Symbology =
    sym && (sym.type === "stretch" || sym.type === "classified")
      ? sym
      : { type: "stretch", stretch: "custom", colormap: base.colormap, min: base.min, max: base.max };
  const setStretch = (method: StretchMethod, extra: Partial<Symbology> = {}) => {
    const next = { ...current, ...extra, type: "stretch" as const, stretch: method };
    const [min, max] = stretchRange(stats, method, { percent: next.percent, stddevs: next.stddevs, current: [next.min ?? base.min, next.max ?? base.max] });
    set({ ...next, min, max });
  };
  const ramp = rasterSymbologyRamp({ colormap: base.colormap, min: base.min, max: base.max }, current);
  return (
    <>
      <SegmentedControl
        label={t("sym.drawingStyle")}
        value={current.type === "classified" ? "classified" : "stretch"}
        options={[
          { value: "stretch", label: t("sym.stretch") },
          { value: "classified", label: t("sym.classes") },
        ]}
        onChange={(t) =>
          t === "classified"
            ? set({ ...current, type: "classified", method: methods.classes[0], breaks: classBreaks(stats, methods.classes[0]!, 5), colors: undefined })
            : setStretch(methods.stretch[0]!)
        }
      />
      <Histogram
        stats={stats}
        unit={base.unit}
        colorAt={(v) => hex(rampColorAt(ramp, v))}
        marks={current.type === "classified" ? (current.breaks ?? []) : [ramp.min, ramp.max]}
      />
      {current.type === "stretch" ? (
        <>
          <Select
            size="sm"
            label={t("sym.stretch")}
            value={current.stretch ?? "custom"}
            options={methods.stretch.map((m) => ({ value: m, label: t(STRETCH_LABELS[m]) }))}
            onChange={(m) => setStretch(m)}
          />
          {current.stretch === "percent" ? (
            <NumberFieldSm
              label={t("sym.percentClippedAtEach")}
              value={current.percent ?? 2}
              onCommit={(v) => setStretch("percent", { percent: Math.max(0, Math.min(49, v)) })}
            />
          ) : null}
          {current.stretch === "stddev" ? (
            <NumberFieldSm
              label={t("sym.standardDeviations")}
              value={current.stddevs ?? 2}
              onCommit={(v) => setStretch("stddev", { stddevs: Math.max(0.1, v) })}
            />
          ) : null}
          <div className="rgl-symbology__row">
            <NumberFieldSm
              label={t("sym.from")}
              value={current.min}
              onCommit={(v) => v < (current.max ?? Infinity) && set({ ...current, stretch: "custom", min: v })}
            />
            <NumberFieldSm
              label={t("sym.to")}
              value={current.max}
              onCommit={(v) => v > (current.min ?? -Infinity) && set({ ...current, stretch: "custom", max: v })}
            />
          </div>
          <RampPicker
            colormap={current.colormap ?? base.colormap}
            reverse={current.reverse}
            onChange={(c, r) => set({ ...current, colormap: c, reverse: r })}
          />
        </>
      ) : (
        <ClassifiedControls sym={{ ...current, colormap: current.colormap ?? base.colormap }} stats={stats} set={set} methods={methods.classes} />
      )}
    </>
  );
}

function RasterOptions({
  target,
  sym,
  set,
}: {
  id: string;
  target: Extract<SymbologyTarget, { kind: "raster" }>;
  sym: Symbology | undefined;
  set: (s: Symbology) => void;
}) {
  const t = useT();
  const [nonce, setNonce] = useState(0);
  const { stats, loading, error } = useRasterStats(target, nonce);
  const base = target.ramp;
  if (loading && !stats)
    return (
      <p className="rgl-muted rgl-symbology__loading" role="status">
        <Spinner size="sm" /> Reading values…
      </p>
    );
  const usable = stats ?? rangeStats(base.min, base.max);
  return (
    <>
      {error || !stats ? <p className="rgl-muted">{t("sym.usingTheCatalogsRange")}</p> : null}
      <RasterControls
        base={base}
        stats={usable}
        sym={sym}
        set={set}
        methods={
          stats
            ? { stretch: ["minmax", "percent", "stddev", "custom"], classes: ["jenks", "equal", "quantile", "stddev", "manual"] }
            : { stretch: ["custom"], classes: ["equal", "manual"] }
        }
      />
      {stats ? (
        <p className="rgl-muted rgl-symbology__scope">
          {t("sym.fromThisStep")}{" "}
          <Button variant="quiet" onClick={() => setNonce((n) => n + 1)}>
            {t("sym.readAgain")}
          </Button>
        </p>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Wind

function WindOptions({
  id,
  target,
  sym,
  set,
}: {
  id: string;
  target: Extract<SymbologyTarget, { kind: "wind" }>;
  sym: Symbology | undefined;
  set: (s: Symbology) => void;
}) {
  const t = useT();
  const { symbologyTargets, titleOf, collections } = usePortolan();
  const base = target.ramp;
  const wind: WindSymbology = sym?.wind ?? { streaks: "white" };
  const keep: Symbology = sym ?? { type: "stretch", stretch: "custom", colormap: base.colormap, min: base.min, max: base.max };
  // Layers that can colour the streaks: raster time series (animated grids, or COG items), on the map or not. The streaks
  // read the layer's files themselves, so it can stay off: coloured streaks over a field of the same colours vanish.
  const layers = collections
    .filter(
      (c) =>
        c.id !== id && !windOf(c) && (animationOf(c) || renderPath(c).kind === "items" || symbologyTargets[c.id]?.kind === "raster") && c.itemLinks.length > 0,
    )
    .map((c) => c.id);
  const setWind = (w: Partial<WindSymbology>) => set({ ...keep, wind: { ...wind, ...w } });
  const streakLayer = wind.layer && layers.includes(wind.layer) ? wind.layer : layers[0];
  return (
    <>
      <SegmentedControl
        label={t("sym.streakColour")}
        value={wind.streaks}
        options={[
          { value: "white", label: t("sym.white") },
          { value: "speed", label: t("sym.speed") },
          { value: "layer", label: t("sym.anotherLayer") },
        ]}
        onChange={(s) => setWind({ streaks: s, ...(s === "layer" ? { layer: streakLayer } : {}) })}
      />
      {wind.streaks === "layer" ? (
        layers.length ? (
          <>
            <Select
              size="sm"
              label={t("sym.colourStreaksBy")}
              value={streakLayer ?? ""}
              options={layers.map((l) => ({ value: l, label: titleOf(l) }))}
              onChange={(l) => setWind({ layer: l })}
            />
            <p className="rgl-muted">{t("sym.streaksTakeThisLayers")}</p>
          </>
        ) : (
          <p className="rgl-muted">{t("sym.noTimeLayerTo")}</p>
        )
      ) : null}
      {target.field ? <Switch label={t("sym.colouredFieldUnderThe")} checked={wind.field !== false} onChange={(v) => setWind({ field: v })} /> : null}
      {(target.field && wind.field !== false) || wind.streaks === "speed" ? (
        <RasterControls
          base={base}
          stats={rangeStats(base.min, base.max)}
          sym={keep}
          set={(s) => set({ ...s, wind })}
          methods={{ stretch: ["custom"], classes: ["equal", "manual"] }}
        />
      ) : null}
    </>
  );
}

/**
 * Save on the symbology panel, for a dataset's owner or an administrator when the portal saves styles: names the style,
 * makes it the default or not, and saves it to the catalog (the symbology, and for vector data the layers as a MapLibre
 * style file).
 */
function SaveStyle({ id, sym }: { id: string; sym: Symbology | undefined }) {
  const t = useT();
  const { adapter, self, can } = usePortal();
  const { map, getCollection, refreshCatalog } = usePortolan();
  const sharing = usePortalQuery((a) => (self ? a.getSharing(id) : Promise.resolve(null)), [id, self?.id]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [isDefault, setDefault] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const collection = getCollection(id);
  if (!adapter.saveItemStyle || !collection || !(can("content:edit-any") || canEditItem(self, sharing.data))) return null;
  const suggested = sym?.field ? t("sym.byField", { field: sym.field }) : t("sym.default");
  return (
    <>
      <Button
        variant="primary"
        disabled={!sym}
        onClick={() => {
          setTitle(suggested);
          setDefault(true);
          setError(null);
          setOpen(true);
        }}
      >
        {t("form.save")}
      </Button>
      {open && sym ? (
        <Dialog
          open
          onClose={() => setOpen(false)}
          heading={t("sym.saveStyle")}
          size="sm"
          footer={
            <FormActions
              onCancel={() => setOpen(false)}
              disabled={!title.trim()}
              onSave={async () => {
                setError(null);
                try {
                  const name = title.trim();
                  const style = map ? styleFromMap(map, collection, name) : undefined;
                  await adapter.saveItemStyle!(id, { title: name, symbology: cleanSymbology(sym), default: isDefault, ...(style ? { style } : {}) });
                  setOpen(false);
                  void (async () => {
                    for (const wait of [1000, 4000, 12000]) {
                      await new Promise((r) => setTimeout(r, wait));
                      if (await refreshCatalog().catch(() => false)) return;
                    }
                  })();
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                  throw e;
                }
              }}
            />
          }
        >
          <div className="rgl-form">
            <TextField label={t("catalog.sortName")} value={title} onChange={setTitle} placeholder={suggested} />
            <Switch label={t("sym.openMapsWithThis")} checked={isDefault} onChange={setDefault} />
            {error ? <Notice kind="error">{error}</Notice> : null}
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
