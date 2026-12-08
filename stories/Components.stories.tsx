import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import {
  CatalogBrowser,
  CollectionGallery,
  CollectionLayer,
  DataUrls,
  ItemDetails,
  DownloadPanel,
  FeatureInfo,
  Legend,
  Map,
  PortolanProvider,
  TimeSlider,
  usePortolan,
} from "../src";
import { CATALOG_URL } from "./catalog";

const meta = {
  title: "Components",
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const Provider = ({ children, visible = [] }: { children: ReactNode; visible?: string[] }) => (
  <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={visible}>
    {children}
  </PortolanProvider>
);

/** Lists collections grouped by sub-catalog. Toggling, style choice and zoom-to act on the shared provider state. */
export const CatalogBrowserStory: Story = {
  name: "CatalogBrowser",
  render: () => (
    <Provider>
      <div style={{ maxWidth: 380 }}>
        <CatalogBrowser searchable />
      </div>
    </Provider>
  ),
};

function StylePicker({ id }: { id: string }) {
  const { getCollection, styleKeys, setStyleKey } = usePortolan();
  const c = getCollection(id);
  if (!c) return null;
  return (
    <span className="rgl-field">
      <label htmlFor="style-pick">Style</label>
      <select id="style-pick" value={styleKeys[id] ?? c.styles[0]?.key} onChange={(e) => setStyleKey(id, e.target.value)}>
        {c.styles.map((s) => (
          <option key={s.key} value={s.key}>
            {s.title}
          </option>
        ))}
      </select>
    </span>
  );
}

/** One collection on a map with its legend: what an app embedding a single dataset would use. */
export const SingleCollection: Story = {
  render: () => (
    <Provider visible={["boundaries/us-counties"]}>
      <div style={{ display: "grid", gap: 12 }}>
        <StylePicker id="boundaries/us-counties" />
        <div style={{ height: 420, position: "relative" }}>
          <Map label="US counties" center={[-96, 38]} zoom={3}>
            <CollectionLayer collectionId="boundaries/us-counties" />
            <FeatureInfo />
          </Map>
        </div>
        <div style={{ maxWidth: 380 }}>
          <Legend />
        </div>
      </div>
    </Provider>
  ),
};

/** Steps through times. Here the steps are passed in (hourly); with `collectionId` they come from the collection's items. */
export const TimeSliderStory: Story = {
  name: "TimeSlider",
  render: () => {
    const start = Date.UTC(2026, 6, 1);
    const times = Array.from({ length: 24 }, (_, h) => new Date(start + h * 3600_000).toISOString());
    return (
      <Provider>
        <div style={{ maxWidth: 420 }}>
          <TimeSlider times={times} label="Forecast hour" />
        </div>
      </Provider>
    );
  },
};

/** The files behind what's on the map. Pass `collectionIds="all"` to list every collection in view. */
export const DownloadPanelStory: Story = {
  name: "DownloadPanel",
  render: () => (
    <Provider visible={["boundaries/us-counties", "raster/sample-scenes"]}>
      <div style={{ maxWidth: 420 }}>
        <DownloadPanel collectionIds={["boundaries/us-counties", "raster/sample-scenes"]} inView={false} />
      </div>
    </Provider>
  ),
};

/** A portal-style page for one collection: overview, fields, data and files, with facts and GIS URLs beside them. */
export const ItemDetailsStory: Story = {
  name: "ItemDetails",
  render: () => (
    <Provider>
      <ItemDetails collectionId="boundaries/boston-open-space" onOpenInMap={() => {}} />
    </Provider>
  ),
};

/** The catalog as cards. */
export const CollectionGalleryStory: Story = {
  name: "CollectionGallery",
  render: () => (
    <Provider>
      <CollectionGallery onOpen={() => {}} />
    </Provider>
  ),
};

/** URLs to paste into QGIS, ArcGIS Pro or code: the STAC collection and each data file. */
export const DataUrlsStory: Story = {
  name: "DataUrls",
  render: () => (
    <Provider>
      <div style={{ maxWidth: 420 }}>
        <DataUrls collectionId="boundaries/boston-open-space" />
      </div>
    </Provider>
  ),
};
