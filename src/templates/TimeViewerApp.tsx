import { Download } from "lucide-react";
import type { ReactNode } from "react";
import type { BBox } from "../catalog/types";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { MapLegend } from "../components/Legend";
import { TimeSlider } from "../components/TimeSlider";
import { useCollection } from "../context/PortolanContext";
import { Panel } from "../layout/Panel";
import { Shell } from "../layout/Shell";
import { AppHeader, AppProviders, DatasetMap, Translated, type AppBaseProps } from "./AppFrame";

export interface TimeViewerAppProps extends AppBaseProps {
  /** The id of the time-enabled collection to play. */
  collectionId: string;
  /** Time steps; default the collection's item times. */
  times?: string[];
  /** The slider's label. Default "Time". */
  timeLabel?: string;
  /** Where the map opens, as [west, south, east, north]. Default: the collection's extent. */
  bounds?: BBox;
  /** Draw something per time step yourself (e.g. one layer per hour); defaults to the collection's layer. */
  children?: ReactNode;
}

function Header({ collectionId, title, subtitle, logo }: Pick<TimeViewerAppProps, "collectionId" | "title" | "subtitle" | "logo">) {
  const c = useCollection(collectionId);
  return <AppHeader title={title} fallbackTitle={c?.title} subtitle={subtitle} logo={logo} />;
}

/** A map driven by a time slider, with legend and downloads for the current time: the pattern for forecasts and time series. */
export function TimeViewerApp({ collectionId, times, timeLabel, title, subtitle, logo, bounds, children, ...data }: TimeViewerAppProps) {
  return (
    <AppProviders {...data} initialVisible={[collectionId]}>
      <Translated>
        {(t) => (
          <Shell
            header={<Header collectionId={collectionId} title={title} subtitle={subtitle} logo={logo} />}
            endLabel={t("item.files")}
            endIcon={Download}
            end={
              <Panel heading={t("app.filesAtThisTime")} headingLevel={2}>
                <DownloadPanel collectionIds={[collectionId]} headingLevel={3} />
              </Panel>
            }
            bottom={<TimeSlider collectionId={collectionId} times={times} label={timeLabel} />}
          >
            <DatasetMap collectionId={collectionId} label={t("app.timeMap")} bounds={bounds}>
              {children ?? <CollectionLayer collectionId={collectionId} />}
              <FeatureInfo />
              <MapLegend />
            </DatasetMap>
          </Shell>
        )}
      </Translated>
    </AppProviders>
  );
}
