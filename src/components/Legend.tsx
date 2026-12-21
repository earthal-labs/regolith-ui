import { MapOverlay, type OverlayPosition } from "../layout/MapOverlay";
import { PanelBox } from "../layout/Panel";
import { LayoutList } from "lucide-react";
import { useMemo, type ElementType, type ReactElement, type ReactNode } from "react";
import { rampLegend, type RasterRamp } from "../catalog/colormap";
import { formatNumber, legendFromClasses, legendFromLayers, type LegendSection } from "../catalog/legend";
import { renderPath } from "../catalog/render";
import { RAMP_META_KEY, RAMP_TITLE_META_KEY } from "../catalog/style";
import { usePortolan } from "../context/PortolanContext";
import { Loader } from "../layout/feedback";
import { EmptyState } from "../ui/Skeleton";
import { useT } from "../i18n/I18n";
import type { Translate } from "../i18n/core";

export interface LegendProps {
  /** Collections to show; defaults to every visible one. */
  collectionIds?: string[];
  /** Most entries per section before "and N more". Default 12. */
  maxEntries?: number;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** What shows when no layer is on: a short empty state by default; `null` shows nothing (a legend over the map). */
  empty?: ReactNode;
  /**
   * List a layer that is on but not drawn, with its reason, where its symbols would be. Default true. `MapLegend`
   * leaves it to `MapProblems`, which says it over the same map.
   */
  showProblems?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

function Swatch({ symbol, color }: { symbol: LegendSection["symbol"]; color: string }) {
  return <span className={`rgl-swatch rgl-swatch--${symbol}`} style={{ ["--rgl-swatch" as string]: color }} aria-hidden="true" />;
}

function Section({ section }: { section: LegendSection }) {
  const t = useT();
  if (section.kind === "ramp") {
    const stops = section.entries.map((e, i) => `${e.color} ${(i / Math.max(1, section.entries.length - 1)) * 100}%`).join(", ");
    return (
      <div className="rgl-legend__section">
        {section.title ? <p className="rgl-legend__label">{section.title}</p> : null}
        <div className="rgl-legend__ramp" style={{ background: `linear-gradient(to right, ${stops})` }} aria-hidden="true" />
        <ul className="rgl-legend__ramp-labels">
          {section.entries.map((e, i) => (
            <li key={i}>{e.label}</li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="rgl-legend__section">
      {section.title && section.kind !== "single" ? <p className="rgl-legend__label">{section.title}</p> : null}
      <ul className="rgl-legend__entries">
        {section.entries.map((e, i) => (
          <li key={i}>
            <Swatch symbol={section.symbol} color={e.color} />
            <span>{e.label}</span>
          </li>
        ))}
      </ul>
      {section.more > 0 ? <p className="rgl-muted">{t("legend.more", { n: section.more })}</p> : null}
    </div>
  );
}

/** A raster ramp's legend: classes for a classified ramp, else a ramp from its min to max. */
function rasterSection(ramp: RasterRamp, t: Translate, title?: string): LegendSection {
  const heading = title ? (ramp.unit ? `${title} (${ramp.unit})` : title) : ramp.unit;
  if (ramp.breaks?.length && ramp.colors?.length === ramp.breaks.length + 1) {
    const b = ramp.breaks;
    const entries = ramp.colors.map((color, i) => ({
      color,
      label:
        i === 0
          ? t("legend.under", { value: formatNumber(b[0]) })
          : i === b.length
            ? t("legend.over", { value: formatNumber(b[i - 1]) })
            : t("legend.range", { from: formatNumber(b[i - 1]), to: formatNumber(b[i]) }),
    }));
    return { title: heading, kind: "classes", symbol: "raster", entries, more: 0 };
  }
  return { title: heading, kind: "ramp", symbol: "raster", entries: rampLegend(ramp).map((s) => ({ label: formatNumber(s.value), color: s.color })), more: 0 };
}

interface LegendBlock {
  id: string;
  title: string;
  styleTitle?: string;
  sections: LegendSection[];
  /** Why a layer that is on isn't drawn; shown in place of its symbols. */
  problem?: string;
}

/** A legend for the collections on the map, built from the styles actually drawn and the catalog's metadata. */
export function Legend({ collectionIds, maxEntries, headingLevel = 3, empty, showProblems = true, className }: LegendProps) {
  const { visible, getCollection, renderedLayers, styleKeys, titleOf, status, problems } = usePortolan();
  const t = useT();
  const ids = collectionIds ?? visible;
  // A layer that is on but not drawn yet (the catalog or the map is still loading) is on its way, not missing.
  const waiting = ids.some((id) => visible.includes(id) && !renderedLayers[id] && !problems[id] && (status === "loading" || !!getCollection(id)));
  const Heading = `h${headingLevel}` as ElementType;

  const blocks = useMemo(
    () =>
      ids.flatMap((id): LegendBlock[] => {
        const collection = getCollection(id);
        const layers = renderedLayers[id];
        if (!collection) return [];
        // On but not drawn: its place in the legend says why.
        if (!layers) return showProblems && visible.includes(id) && problems[id] ? [{ id, title: titleOf(id), sections: [], problem: problems[id] }] : [];
        const path = renderPath(collection);
        const styleKey = styleKeys[id] ?? collection.styles[0]?.key;
        const styleTitle = collection.styles.find((s) => s.key === styleKey)?.title;
        let sections: LegendSection[];
        const ramp = layers.map((l) => (l as { metadata?: Record<string, unknown> }).metadata?.[RAMP_META_KEY] as RasterRamp | undefined).find(Boolean);
        const rampSections = layers
          .map((l) => (l as { metadata?: Record<string, unknown> }).metadata)
          .flatMap((m) => {
            const r = m?.[RAMP_META_KEY] as RasterRamp | undefined;
            return r ? [rasterSection(r, t, m?.[RAMP_TITLE_META_KEY] as string | undefined)] : [];
          });
        if (ramp) {
          sections = rampSections;
        } else if (path.kind === "cog") {
          const classes = path.asset.classes ?? collection.assets.find((a) => a.classes)?.classes;
          sections = classes ? [legendFromClasses(classes)] : [];
        } else {
          // Title a section coloured by a column with the column's title (else its short description) and unit, as FeatureInfo labels it.
          sections = legendFromLayers(layers, collection.title, maxEntries, t).map((section) => {
            const column = section.property ? collection.columns.find((c) => c.name === section.property) : undefined;
            const short = column?.title?.trim() || (column?.description && column.description.length <= 48 ? column.description : undefined);
            if (!column || (!short && !column.unit)) return section;
            const name = short ?? section.title ?? column.name;
            return { ...section, title: column.unit ? `${name} (${column.unit})` : name };
          });
        }
        return [{ id, title: titleOf(id), styleTitle, sections }];
      }),
    [ids, getCollection, renderedLayers, styleKeys, maxEntries, titleOf, t, visible, problems, showProblems],
  );

  if (blocks.length === 0) {
    if (empty !== undefined) return <>{empty}</>;
    if (waiting)
      return (
        <PanelBox className={["rgl-legend", className].filter(Boolean).join(" ")}>
          <Loader label={t("ui.loading")} />
        </PanelBox>
      );
    return (
      <PanelBox className={["rgl-legend", className].filter(Boolean).join(" ")}>
        <EmptyState compact icon={<LayoutList size={22} />} heading={t("legend.empty")} headingLevel={Math.min(headingLevel, 4) as 2 | 3 | 4} />
      </PanelBox>
    );
  }
  return (
    <PanelBox className={["rgl-legend", className].filter(Boolean).join(" ")}>
      {blocks.map((b) => (
        <section key={b.id} className="rgl-legend__block">
          <Heading className="rgl-legend__title">{b.title}</Heading>
          {b.styleTitle && b.sections.length > 0 ? <p className="rgl-muted">{b.styleTitle}</p> : null}
          {b.problem ? <p className="rgl-muted">{b.problem}</p> : b.sections.length === 0 ? <p className="rgl-muted">{t("legend.ownColours")}</p> : null}
          {b.sections.map((s, i) => (
            <Section key={i} section={s} />
          ))}
        </section>
      ))}
    </PanelBox>
  );
}

export interface MapLegendProps extends Omit<LegendProps, "empty"> {
  /** The map corner. Default top-left. */
  position?: OverlayPosition;
  /** The folded button's text. Default "Legend". */
  label?: string;
  /** Start open. Default: open on screens wider than a phone, folded on phones. */
  defaultOpen?: boolean;
}

/**
 * The legend as a card over the map that folds to a small "Legend" button: folded on phones from the start, so it
 * never covers the map, and hidden while no layer is on or none could be drawn. Put it inside a `<Map>`. A layer
 * that can't be drawn is left to `MapProblems`.
 */
export function MapLegend({ position = "top-left", label: labelGiven, defaultOpen, headingLevel = 2, ...rest }: MapLegendProps): ReactElement | null {
  const { visible, problems, renderedLayers } = usePortolan();
  const t = useT();
  const label = labelGiven ?? t("legend.label");
  const ids = rest.collectionIds ?? visible;
  // Nothing to explain while no layer is on, or when none of them could be drawn: `MapProblems` says why.
  if (ids.length === 0 || (!rest.showProblems && ids.every((id) => problems[id] && !renderedLayers[id]))) return null;
  return (
    <MapOverlay position={position} label={label} icon={<LayoutList size={16} aria-hidden="true" />} defaultOpen={defaultOpen} className="rgl-maplegend">
      <Legend headingLevel={headingLevel} empty={null} showProblems={false} {...rest} />
    </MapOverlay>
  );
}
