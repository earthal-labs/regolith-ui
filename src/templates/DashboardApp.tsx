import type { ReactNode } from "react";
import type { FetchLike } from "../catalog/load";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { PortolanProvider, useCollection } from "../context/PortolanContext";
import { Chart, type ChartAggregate } from "../data/Chart";
import { FeatureFilter } from "../data/FeatureFilter";
import { FeatureSearch } from "../data/FeatureSearch";
import { SummaryStats } from "../data/SummaryStats";
import { Loader } from "../layout/feedback";
import { Panel } from "../layout/Panel";
import { HeaderBar, Shell } from "../layout/Shell";
import type { BBox } from "../catalog/types";

export interface DashboardAppProps {
  catalogUrl: string;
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
  bounds?: BBox;
  title?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  fetch?: FetchLike;
}

function Header({ collectionId, title, subtitle, logo, searchDetailColumn }: Pick<DashboardAppProps, "collectionId" | "title" | "subtitle" | "logo" | "searchDetailColumn">) {
  const c = useCollection(collectionId);
  return (
    <HeaderBar
      title={title ?? c?.title ?? <Loader variant="inline" label="Loading" />}
      subtitle={subtitle}
      logo={logo}
      actions={<FeatureSearch collectionId={collectionId} detailColumn={searchDetailColumn} label="Find a place" className="rgl-headerbar__search" />}
    />
  );
}

/**
 * A dashboard for one dataset: search in the header, a filter on the left, the map, and headline
 * figures and charts on the right that follow the filter and the map view.
 * The pattern for an at-a-glance public or client page.
 */
export function DashboardApp({
  catalogUrl,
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
  fetch,
}: DashboardAppProps) {
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={[collectionId]} fetch={fetch}>
      <Shell
        header={<Header collectionId={collectionId} title={title} subtitle={subtitle} logo={logo} searchDetailColumn={searchDetailColumn} />}
        start={
          <Panel heading="Filter">
            <FeatureFilter collectionId={collectionId} />
          </Panel>
        }
        end={
          <Panel heading={followMap ? "In view" : "Summary"}>
            <div className="rgl-dashboard">
              <SummaryStats collectionId={collectionId} column={statColumn} stats={statColumn ? ["count", "sum"] : ["count"]} unit={statUnit} columnLabel={statLabel} inView={followMap} />
              {charts.map((c) => (
                <Chart key={`${c.column}-${c.valueColumn ?? ""}`} collectionId={collectionId} inView={followMap} {...c} />
              ))}
              <Legend headingLevel={3} />
            </div>
          </Panel>
        }
      >
        <Map label="Dashboard map" bounds={bounds} controls={{ fullscreen: true }}>
          <CollectionLayer collectionId={collectionId} />
          <FeatureInfo />
        </Map>
      </Shell>
    </PortolanProvider>
  );
}
