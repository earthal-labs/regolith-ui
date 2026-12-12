import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { DataUrls, ItemDetails, PortolanProvider, CatalogPortalApp } from "../../src";
import { CATALOG_URL } from "../catalog";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../sampleCatalog";

const meta = { title: "Data/Item page", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const Provider = ({ children, visible = [] }: { children: ReactNode; visible?: string[] }) => (
  <PortolanProvider catalogUrl={CATALOG_URL} initialVisible={visible}>
    {children}
  </PortolanProvider>
);

/** A portal-style page for one collection: overview, fields, data and files, with facts and GIS URLs beside them. */
export const ItemDetailsStory: Story = {
  name: "ItemDetails",
  render: () => (
    <Provider>
      <ItemDetails collectionId="boundaries/boston-open-space" onOpenInMap={() => {}} />
    </Provider>
  ),
};

/** URLs to paste into desktop GIS or code: the STAC collection and each data file. */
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

/** The portal's item page for one sample dataset. */
export const ItemPage: Story = {
  name: "CatalogPortalApp: item page",
  render: () => (
    <CatalogPortalApp
      catalogUrl={SAMPLE_CATALOG_URL}
      fetch={sampleFetch}
      subtitle="Open data portal"
      syncUrl={false}
      initialItem="boundaries/heat-index-blocks"
    />
  ),
};
