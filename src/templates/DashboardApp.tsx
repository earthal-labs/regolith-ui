import { ChartColumn, ListFilter } from "lucide-react";
import type { ReactElement } from "react";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { Legend } from "../components/Legend";
import { useCollection } from "../context/PortolanContext";
import { Chart, type ChartAggregate } from "../data/Chart";
import { FeatureFilter } from "../data/FeatureFilter";
import { FeatureSearch } from "../data/FeatureSearch";
import { SummaryStats } from "../data/SummaryStats";
import { Panel } from "../layout/Panel";
import { Shell } from "../layout/Shell";
import { AppHeader, AppProviders, DatasetMap, Translated, type AppBaseProps } from "./AppFrame";
import type { BBox } from "../catalog/types";
import { useT } from "../i18n/I18n";

export interface DashboardAppProps extends AppBaseProps {
  /** The collection the dashboard summarises. */
  collectionId: string;
  /** A number column for the headline figures (total, average). */
  statColumn?: string;
  /** Unit after the headline figures, e.g. "acres". */
  statUnit?: string;
  /** Name for the stat column in labels, e.g. "area". */
  statLabel?: string;
  /** Columns to chart, one chart each. */
  charts?: { column: string; valueColumn?: string; aggregate?: ChartAggregate; title?: string }[];
  /** Detail column under each search result. */
  searchDetailColumn?: string;
  /** Figures follow the map view (default) or the whole dataset. */
  followMap?: boolean;
  /** Where the map opens, as [west, south, east, north]. Default: the collection's extent. */
  bounds?: BBox;
}

function Header({
  collectionId,
  title,
  subtitle,
  logo,
  searchDetailColumn,
}: Pick<DashboardAppProps, "collectionId" | "title" | "subtitle" | "logo" | "searchDetailColumn">) {
  const t = useT();
  const c = useCollection(collectionId);
  return (
    <AppHeader
      title={title}
      fallbackTitle={c?.title}
      subtitle={subtitle}
      logo={logo}
      actions={<FeatureSearch collectionId={collectionId} detailColumn={searchDetailColumn} label={t("app.findAPlace")} className="rgl-headerbar__search" />}
    />
  );
}

/**
 * A dashboard for one dataset: search in the header, a filter on the left, the map, and headline
 * figures and charts on the right that follow the filter and the map view.
 * The pattern for an at-a-glance public or client page.
 */
export function DashboardApp({
  collectionId,
  statColumn,
  statUnit,
  statLabel,
  charts = [],
  searchDetailColumn,
  followMap = true,
  bounds,
  title,
  subtitle,
  logo,
  ...data
}: DashboardAppProps): ReactElement {
  return (
    <AppProviders {...data} initialVisible={[collectionId]}>
      <Translated>
        {(t) => (
          <Shell
            header={<Header collectionId={collectionId} title={title} subtitle={subtitle} logo={logo} searchDetailColumn={searchDetailColumn} />}
            startLabel={t("app.filter")}
            startIcon={ListFilter}
            endLabel={followMap ? t("app.inView") : t("app.summary")}
            endIcon={ChartColumn}
            start={
              <Panel heading={t("app.filter")}>
                <FeatureFilter collectionId={collectionId} />
              </Panel>
            }
            end={
              <Panel heading={followMap ? t("app.inView") : t("app.summary")}>
                <div className="rgl-dashboard">
                  <SummaryStats
                    collectionId={collectionId}
                    column={statColumn}
                    stats={statColumn ? ["count", "sum"] : ["count"]}
                    unit={statUnit}
                    columnLabel={statLabel}
                    inView={followMap}
                  />
                  {charts.map((c) => (
                    <Chart key={`${c.column}-${c.valueColumn ?? ""}`} collectionId={collectionId} inView={followMap} {...c} />
                  ))}
                  <Legend headingLevel={3} />
                </div>
              </Panel>
            }
          >
            <DatasetMap collectionId={collectionId} label={t("app.dashboardMap")} bounds={bounds} controls={{ fullscreen: true }}>
              <CollectionLayer collectionId={collectionId} />
              <FeatureInfo />
            </DatasetMap>
          </Shell>
        )}
      </Translated>
    </AppProviders>
  );
}
