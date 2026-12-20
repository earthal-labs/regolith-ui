import { ListFilter, Table2 } from "lucide-react";
import type { ReactElement } from "react";
import type { BBox } from "../catalog/types";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { MapLegend } from "../components/Legend";
import { useCollection } from "../context/PortolanContext";
import { AttributeTable } from "../data/AttributeTable";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { Panel } from "../layout/Panel";
import { Shell } from "../layout/Shell";
import { AppHeader, AppProviders, DatasetMap, Translated, type AppBaseProps } from "./AppFrame";
import { Tabs } from "../layout/Tabs";

export interface DataViewerAppProps extends AppBaseProps {
  /** The one collection this app is about. */
  collectionId: string;
  /** Where the map opens, as [west, south, east, north]. Default: the collection's extent. */
  bounds?: BBox;
}

function Header({ collectionId, title, subtitle, logo }: Pick<DataViewerAppProps, "collectionId" | "title" | "subtitle" | "logo">) {
  const c = useCollection(collectionId);
  return <AppHeader title={title} fallbackTitle={c?.title} subtitle={subtitle ?? c?.license} logo={logo} />;
}

/**
 * A single-dataset app: map with legend, a filter panel, and tabs for the attribute table, details and downloads.
 * The pattern for publishing one dataset to a client or the public.
 */
export function DataViewerApp({ collectionId, title, subtitle, logo, bounds, ...data }: DataViewerAppProps): ReactElement {
  return (
    <AppProviders {...data} initialVisible={[collectionId]}>
      <Translated>
        {(t) => (
          <Shell
            header={<Header collectionId={collectionId} title={title} subtitle={subtitle} logo={logo} />}
            startLabel={t("app.filter")}
            startIcon={ListFilter}
            bottomLabel={t("item.data")}
            bottomIcon={Table2}
            start={
              <Panel heading={t("app.filter")}>
                <FeatureFilter collectionId={collectionId} />
              </Panel>
            }
            bottom={
              <Tabs
                label={t("item.data")}
                tabs={[
                  { id: "table", label: t("markdown.table"), content: <AttributeTable collectionId={collectionId} defaultInView /> },
                  { id: "details", label: t("item.details"), content: <CollectionInfo collectionId={collectionId} headingLevel={2} /> },
                  { id: "downloads", label: t("app.downloads"), content: <DownloadPanel collectionIds={[collectionId]} inView={false} headingLevel={2} /> },
                ]}
              />
            }
          >
            <DatasetMap collectionId={collectionId} label={t("app.dataMap")} bounds={bounds}>
              <CollectionLayer collectionId={collectionId} />
              <FeatureInfo />
              <MapLegend />
            </DatasetMap>
          </Shell>
        )}
      </Translated>
    </AppProviders>
  );
}
