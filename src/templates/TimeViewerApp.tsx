import type { ReactNode } from "react";
import type { FetchLike } from "../catalog/load";
import type { BBox } from "../catalog/types";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { TimeSlider } from "../components/TimeSlider";
import { PortolanProvider, useCollection } from "../context/PortolanContext";
import { MapOverlay } from "../layout/MapOverlay";
import { Panel } from "../layout/Panel";
import { HeaderBar, Shell } from "../layout/Shell";

export interface TimeViewerAppProps {
  catalogUrl: string;
  collectionId: string;
  /** Time steps; default the collection's item times. */
  times?: string[];
  timeLabel?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  bounds?: BBox;
  fetch?: FetchLike;
  /** Draw something per time step yourself (e.g. one layer per hour); defaults to the collection's layer. */
  children?: ReactNode;
}

function Title({ collectionId, title }: { collectionId: string; title?: ReactNode }) {
  const c = useCollection(collectionId);
  return <>{title ?? c?.title ?? ""}</>;
}

/** A map driven by a time slider, with legend and downloads for the current time: the pattern for forecasts and time series. */
export function TimeViewerApp({ catalogUrl, collectionId, times, timeLabel = "Time", title, subtitle, bounds, fetch, children }: TimeViewerAppProps) {
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={[collectionId]} fetch={fetch}>
      <Shell
        header={<HeaderBar title={<Title collectionId={collectionId} title={title} />} subtitle={subtitle} />}
        end={
          <Panel heading="Files at this time" headingLevel={2}>
            <DownloadPanel collections={[collectionId]} headingLevel={3} />
          </Panel>
        }
        bottom={<TimeSlider collectionId={collectionId} times={times} label={timeLabel} />}
      >
        <Map label="Time map" bounds={bounds}>
          {children ?? <CollectionLayer collectionId={collectionId} />}
          <FeatureInfo />
          <MapOverlay position="top-left">
            <Legend headingLevel={2} />
          </MapOverlay>
        </Map>
      </Shell>
    </PortolanProvider>
  );
}
