import * as maplibregl from "maplibre-gl";
import { MapPin, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactElement } from "react";
import { itemsRamp, type RasterRamp } from "../catalog/colormap";
import { samplePointSeries, type PointValue } from "../catalog/pointSample";
import { shortTime, stepIndexAt, stepItems, timeScale } from "../catalog/time";
import { usePortolan } from "../context/PortolanContext";
import { formatFigure } from "../data/SummaryStats";
import { EmptyState } from "../ui/Skeleton";
import { frameHrefs } from "./AnimatedRasterLayer";
import { dayMidpoint } from "./FeatureTimeline";
import { IconButton, Button } from "../ui/Button";
import { useI18n, useT } from "../i18n/I18n";

export interface PointForecastProps {
  /**
   * Time series to read at the point. Default: the visible collections whose items are single-band COGs with a value
   * range (temperature, gusts, rain...). Others are skipped.
   */
  collectionIds?: string[];
  /** Where to read, instead of waiting for a click (controlled). */
  point?: [lon: number, lat: number] | null;
  /** Called with the clicked point, or null when the panel is closed. */
  onPointChange?: (point: [number, number] | null) => void;
  /** Mark the point on the map. Default true. */
  marker?: boolean;
  /** Heading. Default "Forecast here". */
  heading?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

interface Series {
  id: string;
  title: string;
  unit?: string;
  status: "loading" | "ready" | "empty";
  values: PointValue[];
}

const coord = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;

/** The time series a collection's items make, if they are single-band COGs this panel can read. */
function readable(
  items: Parameters<typeof stepItems>[0],
  period: Parameters<typeof stepItems>[1],
): { hrefs: Map<string, string>; ramp: RasterRamp } | undefined {
  const steps = stepItems(items, period);
  const hrefs = frameHrefs(steps);
  const ramp = itemsRamp(steps);
  return ramp && hrefs.size > 1 ? { hrefs, ramp } : undefined;
}

/**
 * Click the map for every time series at that spot: a small chart per layer with its value now, the whole run of
 * steps, and the current time marked. Choose a time in the list to show it on the map. Values are read straight from
 * the COGs with range requests, a few bytes per step, so it works on catalogs of any size.
 *
 * Put it in a `MapOverlay` or a panel inside a `<Map>`'s provider.
 */
export function PointForecast({
  collectionIds,
  point: controlled,
  onPointChange,
  marker = true,
  heading: headingGiven,
  className,
}: PointForecastProps): ReactElement {
  const { map, visible, getItems, getCollection, titleOf, fetch, timeSummary, time, setTime } = usePortolan();
  const t = useT();
  const heading = headingGiven ?? t("forecast.heading");
  const [clicked, setClicked] = useState<[number, number] | null>(null);
  const point = controlled !== undefined ? controlled : clicked;
  const [series, setSeries] = useState<Series[]>([]);
  const ids = collectionIds ?? visible;
  const idsKey = ids.join("|");
  const onChange = useRef(onPointChange);
  onChange.current = onPointChange;

  // A click on the map picks the point.
  useEffect(() => {
    if (!map) return;
    const onClick = (e: maplibregl.MapMouseEvent) => {
      const p: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      setClicked(p);
      onChange.current?.(p);
    };
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [map]);

  // A pin where it reads.
  useEffect(() => {
    if (!map || !marker || !point) return;
    const pin = new maplibregl.Marker({ color: "#1d5fb8" }).setLngLat(point).addTo(map);
    pin.getElement().setAttribute("aria-hidden", "true");
    return () => {
      pin.remove();
    };
  }, [map, marker, point]);

  useEffect(() => {
    if (!point) {
      setSeries([]);
      return;
    }
    const abort = new AbortController();
    const period = timeSummary?.period ?? "day";
    const start = ids.map((id) => ({ id, title: titleOf(id), status: "loading" as const, values: [] }));
    setSeries(start);
    const update = (id: string, patch: Partial<Series>) => {
      if (!abort.signal.aborted) setSeries((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    };
    for (const id of ids) {
      getItems(id)
        .then(async (items) => {
          const source = readable(items, period);
          if (!source) return update(id, { status: "empty" });
          update(id, { unit: source.ramp.unit });
          const values = await samplePointSeries(source.hrefs, point[0], point[1], source.ramp, fetch, { signal: abort.signal });
          update(id, { status: values.some((v) => v.value !== null) ? "ready" : "empty", values });
        })
        .catch(() => update(id, { status: "empty" }));
    }
    return () => abort.abort();
    // ids is read through idsKey, so a new array with the same ids doesn't start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [point?.[0], point?.[1], idsKey, getItems, fetch, timeSummary, titleOf]);

  const close = () => {
    setClicked(null);
    onChange.current?.(null);
  };

  const shown = series.filter((s) => s.status !== "empty" && getCollection(s.id));
  const cls = ["rgl-pointcast", className].filter(Boolean).join(" ");
  if (!point) {
    return (
      <div className={cls}>
        <EmptyState compact icon={<MapPin size={18} />} heading={t("forecast.click")} />
      </div>
    );
  }
  return (
    <section className={cls} aria-label={heading}>
      <header className="rgl-pointcast__head">
        <div>
          <h3 className="rgl-pointcast__title">{heading}</h3>
          <p className="rgl-pointcast__where">
            {coord(point[1], t("coord.n"), t("coord.s"))}, {coord(point[0], t("coord.e"), t("coord.w"))}
          </p>
        </div>
        <IconButton label={t("forecast.close")} icon={<X size={16} aria-hidden="true" />} onClick={close} />
      </header>
      {series.length > 0 && shown.length === 0 && series.every((s) => s.status === "empty") ? (
        <p className="rgl-pointcast__none">{t("forecast.none")}</p>
      ) : null}
      {shown.map((s) => (
        <SeriesChart key={s.id} series={s} time={time} onPick={setTime} />
      ))}
    </section>
  );
}

function SeriesChart({ series, time, onPick }: { series: Series; time: string | null; onPick: (time: string) => void }): ReactElement {
  const id = useId();
  const { t, locale } = useI18n();
  const times = useMemo(() => series.values.map((v) => v.time), [series.values]);
  const scale = useMemo(() => timeScale(times), [times]);
  const label = (iso: string) => shortTime(iso, { scale, locale });
  const pick = (iso: string) => onPick(scale === "date" ? dayMidpoint(iso) : iso);
  const current = times.length ? stepIndexAt(times, time) : -1;
  const now = current >= 0 ? series.values[current]?.value : null;
  const unit = series.unit ? ` ${series.unit}` : "";
  const ready = series.status === "ready";
  const nums = series.values.map((v) => v.value).filter((v): v is number => v !== null);
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const span = hi - lo || 1;
  const W = 240;
  const H = 56;
  const x = (i: number) => (series.values.length > 1 ? (i / (series.values.length - 1)) * W : 0);
  const y = (v: number) => H - 4 - ((v - lo) / span) * (H - 8);
  // One path, broken where a step has no data.
  let d = "";
  let pen = false;
  series.values.forEach((v, i) => {
    if (v.value === null) {
      pen = false;
      return;
    }
    d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v.value).toFixed(1)}`;
    pen = true;
  });
  const fromChart = (clientX: number, box: DOMRect) => {
    const i = Math.round(((clientX - box.left) / box.width) * (series.values.length - 1));
    const v = series.values[Math.max(0, Math.min(series.values.length - 1, i))];
    if (v) pick(v.time);
  };

  return (
    <figure className="rgl-pointcast__series" aria-labelledby={`${id}-cap`}>
      <figcaption id={`${id}-cap`} className="rgl-pointcast__name">
        <span>{series.title}</span>
        <span className="rgl-pointcast__now" aria-live="polite">
          {series.status === "loading" ? t("forecast.reading") : now !== null && now !== undefined ? `${formatFigure(now, locale)}${unit}` : t("legend.noData")}
        </span>
      </figcaption>
      {series.status !== "empty" ? (
        // The same boxes while reading as once read, so nothing moves when the values arrive.
        <>
          <svg
            className="rgl-pointcast__spark"
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            onClick={(e) => (ready ? fromChart(e.clientX, e.currentTarget.getBoundingClientRect()) : undefined)}
          >
            <path d={d} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            {current >= 0 ? <line className="rgl-pointcast__cursor" x1={x(current)} x2={x(current)} y1="0" y2={H} vectorEffect="non-scaling-stroke" /> : null}
          </svg>
          <div className="rgl-pointcast__range" aria-hidden="true">
            {ready ? (
              <>
                <span>{label(times[0]!)}</span>
                <span>
                  {formatFigure(lo, locale)}–{formatFigure(hi, locale)}
                  {unit}
                </span>
                <span>{label(times.at(-1)!)}</span>
              </>
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
          <details className="rgl-pointcast__values">
            <summary>{t("forecast.all")}</summary>
            <table className="rgl-chart__table">
              <thead className="rgl-visually-hidden">
                <tr>
                  <th scope="col">{t("time.label")}</th>
                  <th scope="col">{series.title}</th>
                </tr>
              </thead>
              <tbody>
                {series.values.map((v, i) => (
                  <tr key={v.time} aria-current={i === current ? "true" : undefined} className={i === current ? "rgl-timeline__current" : undefined}>
                    <th scope="row">
                      <Button
                        variant="link"
                        size="sm"
                        className="rgl-timeline__pick"
                        onClick={() => pick(v.time)}
                        aria-label={t("time.showOnMap", { time: label(v.time) })}
                      >
                        {label(v.time)}
                      </Button>
                    </th>
                    <td>{v.value === null ? "–" : `${formatFigure(v.value, locale)}${unit}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : null}
    </figure>
  );
}
