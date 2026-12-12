import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { CatalogBrowser, CollectionGallery, CollectionLayer, FeatureInfo, Legend, Map, PortolanProvider, usePortolan } from "../../src";
import { CATALOG_URL } from "../catalog";

const meta = { title: "Catalog/CatalogBrowser and gallery", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const Provider = ({ children, visible = [] }: { children: ReactNode; visible?: string[] }) => (
  <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={visible}>
    {children}
  </PortolanProvider>
);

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

/** The catalog as cards. */
export const CollectionGalleryStory: Story = {
  name: "CollectionGallery",
  render: () => (
    <Provider>
      <CollectionGallery onOpen={() => {}} />
    </Provider>
  ),
};
