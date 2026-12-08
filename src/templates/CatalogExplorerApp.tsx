import { Bookmark, Download, Filter, Info, Layers, ListTree, Map as MapIcon, Ruler, SwatchBook } from "lucide-react";
import type { ReactNode } from "react";
import type { FetchLike } from "../catalog/load";
import { CatalogBrowser } from "../components/CatalogBrowser";
import { DownloadPanel } from "../components/DownloadPanel";
import { FeatureInfo } from "../components/FeatureInfo";
import { CatalogLayers } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { PortolanProvider, usePortolan } from "../context/PortolanContext";
import { CollectionInfo } from "../data/CollectionInfo";
import { FeatureFilter } from "../data/FeatureFilter";
import { ActionPanels, type ActionItem } from "../layout/ActionBar";
import { MapOverlay } from "../layout/MapOverlay";
import { HeaderBar, Shell } from "../layout/Shell";
import { BasemapGallery, type BasemapOption } from "../tools/BasemapGallery";
import { Bookmarks, type Bookmark as BookmarkT } from "../tools/Bookmarks";
import { Coordinates } from "../tools/Coordinates";
import { ExportImage } from "../tools/ExportImage";
import { LayerList } from "../tools/LayerList";
import { Measure } from "../tools/Measure";
import { ShareButton, UrlStateSync } from "../tools/ShareLink";

export interface CatalogExplorerAppProps {
  catalogUrl: string;
  /** App title; defaults to the catalog's title. */
  title?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  initialVisible?: string[];
  basemaps?: BasemapOption[];
  bookmarks?: BookmarkT[];
  /** Keep view and layers in the URL. Default true. */
  syncUrl?: boolean;
  fetch?: FetchLike;
  /** Extra tool panels added to the action bar. */
  extraTools?: ActionItem[];
}

function LayerDetails() {
  const { visible, getCollection } = usePortolan();
  if (visible.length === 0) return <p className="rgl-muted">Turn on a layer to see its details.</p>;
  return (
    <div className="rgl-stack">
      {[...visible].reverse().map((id) => (getCollection(id) ? <CollectionInfo key={id} collectionId={id} /> : null))}
    </div>
  );
}

function Title({ title }: { title?: ReactNode }) {
  const { catalog } = usePortolan();
  return <>{title ?? catalog?.title ?? "Catalog"}</>;
}

/**
 * A complete catalog explorer: an action bar of tools (catalog, layers, legend, filter, details, downloads,
 * bookmarks, basemap, measure) beside the map, with coordinates, export and share. One prop to start: the catalog URL.
 */
export function CatalogExplorerApp({ catalogUrl, title, subtitle, logo, initialVisible, basemaps, bookmarks, syncUrl = true, fetch, extraTools = [] }: CatalogExplorerAppProps) {
  const tools: ActionItem[] = [
    { id: "catalog", label: "Catalog", icon: ListTree, content: <CatalogBrowser headingLevel={3} />, description: "Turn collections on and off." },
    { id: "layers", label: "Layers", icon: Layers, content: <LayerList /> },
    { id: "legend", label: "Legend", icon: SwatchBook, content: <Legend /> },
    { id: "filter", label: "Filter", icon: Filter, content: <FeatureFilter /> },
    { id: "details", label: "Details", icon: Info, content: <LayerDetails /> },
    { id: "downloads", label: "Downloads", icon: Download, content: <DownloadPanel />, description: "Files for what's in view." },
    { id: "bookmarks", label: "Bookmarks", icon: Bookmark, content: <Bookmarks bookmarks={bookmarks} /> },
    { id: "basemap", label: "Basemap", icon: MapIcon, content: <BasemapGallery options={basemaps} /> },
    { id: "measure", label: "Measure", icon: Ruler, content: <Measure /> },
    ...extraTools,
  ];
  return (
    <PortolanProvider catalogUrl={catalogUrl} initialVisible={initialVisible} fetch={fetch}>
      <Shell
        header={
          <HeaderBar
            title={<Title title={title} />}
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
        start={<ActionPanels items={tools} label="Map tools" />}
      >
        <Map label="Catalog map">
          <CatalogLayers />
          <FeatureInfo />
          <MapOverlay position="bottom-right">
            <Coordinates />
          </MapOverlay>
          {syncUrl ? <UrlStateSync /> : null}
        </Map>
      </Shell>
    </PortolanProvider>
  );
}
