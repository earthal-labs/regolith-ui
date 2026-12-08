import type { ReactNode } from "react";
import type { FetchLike } from "../catalog/load";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { PortolanProvider, useCollection } from "../context/PortolanContext";
import { AttributeTable } from "../data/AttributeTable";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { Loader } from "../layout/feedback";
import { MapOverlay } from "../layout/MapOverlay";
import { Panel } from "../layout/Panel";
import { HeaderBar, Shell } from "../layout/Shell";
import { Tabs } from "../layout/Tabs";

export interface DataViewerAppProps {
  catalogUrl: string;
  /** The one collection this app is about. */
  collectionId: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  fetch?: FetchLike;
}

function Header({ collectionId, title, subtitle, logo }: Pick<DataViewerAppProps, "collectionId" | "title" | "subtitle" | "logo">) {
  const c = useCollection(collectionId);
  return <HeaderBar title={title ?? c?.title ?? <Loader variant="inline" label="Loading" />} subtitle={subtitle ?? c?.license} logo={logo} />;
}

/**
 * A single-dataset app: map with legend, a filter panel, and tabs for the attribute table, details and downloads.
 * The pattern for publishing one dataset to a client or the public.
 */
export function DataViewerApp({ catalogUrl, collectionId, title, subtitle, logo, fetch }: DataViewerAppProps) {
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={[collectionId]} fetch={fetch}>
      <Shell
        header={<Header collectionId={collectionId} title={title} subtitle={subtitle} logo={logo} />}
        start={
          <Panel heading="Filter" description="Narrow the map and the table together.">
            <FeatureFilter collectionId={collectionId} />
          </Panel>
        }
        bottom={
          <Tabs
            label="Data"
            tabs={[
              { id: "table", label: "Table", content: <AttributeTable collectionId={collectionId} defaultInView /> },
              { id: "details", label: "Details", content: <CollectionInfo collectionId={collectionId} headingLevel={2} /> },
              { id: "downloads", label: "Downloads", content: <DownloadPanel collections={[collectionId]} inView={false} headingLevel={2} /> },
            ]}
          />
        }
      >
        <Map label="Data map">
          <CollectionLayer collectionId={collectionId} />
          <FeatureInfo />
          <MapOverlay position="top-left">
            <Legend headingLevel={2} />
          </MapOverlay>
        </Map>
      </Shell>
    </PortolanProvider>
  );
}
