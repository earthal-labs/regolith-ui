import type { ReactElement } from "react";
import { Bookmark, Download, Filter, Info, Layers, ListTree, Map as MapIcon, Ruler, SwatchBook } from "lucide-react";
import { CatalogBrowser } from "../components/CatalogBrowser";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CatalogLayers } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { usePortolan } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { ActionPanels, type ActionItem } from "../layout/ActionBar";
import { MapOverlay } from "../layout/MapOverlay";
import { Shell } from "../layout/Shell";
import { CatalogTimeSlider } from "../components/TimeSlider";
import { HoverInfo } from "../components/HoverInfo";
import { AppHeader, AppProviders, type AppBaseProps } from "./AppFrame";
import { BasemapGallery, type BasemapOption } from "../tools/BasemapGallery";
import { Bookmarks, type Bookmark as BookmarkT } from "../tools/Bookmarks";
import { Coordinates } from "../tools/Coordinates";
import { ExportImage } from "../tools/ExportImage";
import { LayerList } from "../tools/LayerList";
import { Measure } from "../tools/Measure";
import { ShareButton, UrlStateSync } from "../tools/ShareLink";

export interface CatalogExplorerAppProps extends AppBaseProps {
  /** Collections shown at start. */
  initialVisible?: string[];
  basemaps?: BasemapOption[];
  bookmarks?: BookmarkT[];
  /** Keep view and layers in the URL. Default true. */
  syncUrl?: boolean;
  /** Extra tool panels added to the action bar. */
  extraTools?: ActionItem[];
  /** Show a feature's name and value next to the mouse (HoverInfo). Default true. */
  hoverInfo?: boolean;
}

function LayerDetails() {
  const { visible, getCollection } = usePortolan();
  if (visible.length === 0) return <p className="rgl-muted">Turn on a layer to see its details.</p>;
  return <div className="rgl-stack">{[...visible].reverse().map((id) => (getCollection(id) ? <CollectionInfo key={id} collectionId={id} /> : null))}</div>;
}

/**
 * A complete catalog explorer: an action bar of tools (catalog, layers, legend, filter, details, downloads,
 * bookmarks, basemap, measure) beside the map, with coordinates, export and share. One prop to start: the catalog URL.
 */
export function CatalogExplorerApp({
  title,
  subtitle,
  logo,
  initialVisible,
  basemaps,
  bookmarks,
  syncUrl = true,
  hoverInfo = true,
  extraTools = [],
  ...data
}: CatalogExplorerAppProps): ReactElement {
  const tools: ActionItem[] = [
    { id: "catalog", label: "Data", icon: ListTree, content: <CatalogBrowser showTitle={false} headingLevel={2} /> },
    { id: "legend", label: "Legend", icon: SwatchBook, content: <Legend /> },
    { id: "layers", label: "Layers", icon: Layers, content: <LayerList /> },
    { id: "details", label: "Details", icon: Info, content: <LayerDetails /> },
    { id: "filter", label: "Filter", icon: Filter, content: <FeatureFilter /> },
    { id: "downloads", label: "Downloads", icon: Download, content: <DownloadPanel />, description: "Files for what's in view." },
    { id: "bookmarks", label: "Bookmarks", icon: Bookmark, content: <Bookmarks bookmarks={bookmarks} /> },
    { id: "basemap", label: "Basemap", icon: MapIcon, content: <BasemapGallery options={basemaps} /> },
    { id: "measure", label: "Measure", icon: Ruler, content: <Measure /> },
    ...extraTools,
  ];
  return (
    <AppProviders {...data} initialVisible={initialVisible}>
      <Shell
        header={
          <AppHeader
            title={title}
            subtitle={subtitle}
            logo={logo}
            actions={
              <>
                <ExportImage label="Export" />
                {syncUrl ? <ShareButton label="Share" /> : null}
              </>
            }
          />
        }
        start={<ActionPanels items={tools} label="Map tools" primary={3} />}
        bottom={<CatalogTimeSlider />}
      >
        <Map label="Catalog map">
          <CatalogLayers />
          <FeatureInfo />
          {hoverInfo ? <HoverInfo /> : null}
          <MapOverlay position="bottom-right" card={false}>
            <Coordinates />
          </MapOverlay>
          {syncUrl ? <UrlStateSync /> : null}
        </Map>
      </Shell>
    </AppProviders>
  );
}
