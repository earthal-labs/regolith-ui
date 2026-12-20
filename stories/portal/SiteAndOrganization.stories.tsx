import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import {
  AccountSettings,
  CatalogExplorerApp,
  CatalogPanel,
  CatalogPortalApp,
  createMemoryPortal,
  HomeStats,
  PortalProvider,
  SiteBar,
  SiteEditor,
  SiteSettings,
  SitePage,
  useDemoAuth,
  usePortolan,
} from "../../src";
import { SAMPLE_CATALOG_URL, sampleFetch } from "../sampleCatalog";
import { bannerSeed, fullSeed, sampleSeed, SITE_USER } from "../support/portalDemo";
import { PortolanProvider, createMemoryWebMaps } from "../../src";

const meta = { title: "Portal/Site and organization", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `CatalogPortalApp` with a `portal` and `home`: it opens on a one-screen Home page, designed on the Organization page
 * and the same for everyone. The site's name leads Home; the tabs are Catalog and Map; the user menu holds Account,
 * Notifications, My content, Groups and Organization for the pages this person's role can use.
 */
export const PortalApp: Story = {
  name: "CatalogPortalApp with a portal",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal({ ...sampleSeed(), latency: 0 }), []);
    const auth = useDemoAuth(SITE_USER);
    return (
      <CatalogPortalApp
        catalogUrl={SAMPLE_CATALOG_URL}
        fetch={sampleFetch}
        auth={auth}
        portal={portal}
        home
        mapHref="#map"
        addHref="#add"
        notificationsHref="#notifications"
        syncUrl={false}
      />
    );
  },
};

/**
 * The organization's banner (Organization > Site > Banner) under the site bar on every page: here a maintenance notice
 * on Home, which still fits one screen. Close it and it stays closed on this device until its words change.
 */
export const PortalWithBanner: Story = {
  name: "Organization banner",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal(bannerSeed()), []);
    const auth = useDemoAuth(SITE_USER);
    return <CatalogPortalApp catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch} auth={auth} portal={portal} home mapHref="#map" syncUrl={false} />;
  },
};

/** The same banner over a full-screen map: it takes its row under the bar, and the map fills what is left. */
export const MapWithBanner: Story = {
  name: "Organization banner on a map",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal(bannerSeed()), []);
    const auth = useDemoAuth(SITE_USER);
    return <CatalogExplorerApp catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch} auth={auth} portal={portal} portalHref="#portal" home syncUrl={false} />;
  },
};

/**
 * The map under the same top bar as the portal: `portalHref` gives it the site's name (a link Home), the portal's tabs
 * with Map marked, and the same user menu, with the map's title in the middle. With `webMaps` it is a map viewer;
 * Share and Save sit with the map's tools.
 */
export const MapWithSiteBar: Story = {
  name: "CatalogExplorerApp with the site bar",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal({ ...sampleSeed(), latency: 0 }), []);
    // Signed in from the start: Save is a tool only for someone who may save maps.
    const auth = useDemoAuth(SITE_USER, true);
    const webMaps = useMemo(() => createMemoryWebMaps({ owner: { id: SITE_USER.id, name: SITE_USER.name } }), []);
    return (
      <CatalogExplorerApp
        catalogUrl={SAMPLE_CATALOG_URL}
        fetch={sampleFetch}
        auth={auth}
        portal={portal}
        webMaps={webMaps}
        webMap={null}
        portalHref="#portal"
        home
        notificationsHref="#notifications"
        syncUrl={false}
      />
    );
  },
};

/**
 * A site with several pages: a map page (`mapHref`) brings a Map tab, and `links` adds pages of your own. On a phone
 * the tabs fold into one menu button and the site's name gives way to a Home icon (or the logo), so the bar keeps to
 * one row whatever the name's length. Try it at phone size from the toolbar.
 */
export const SeveralPages: Story = {
  name: "Site bar with several pages",
  parameters: { layout: "fullscreen" },
  render: () => (
    <CatalogPortalApp
      catalogUrl={SAMPLE_CATALOG_URL}
      fetch={sampleFetch}
      title="Open data of the harbour authority"
      home
      mapHref="#map"
      links={[
        { label: { en: "Documentation", de: "Dokumentation", fr: "Documentation" }, href: "#docs" },
        { label: { en: "About", de: "Über uns", fr: "À propos" }, href: "#about" },
      ]}
      syncUrl={false}
    />
  ),
};

/** `SitePage`: a page of your own (here an upload wizard's first step) under the identical bar. */
export const OwnPage: Story = {
  name: "SitePage (your own page)",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal({ ...sampleSeed(), latency: 0 }), []);
    const auth = useDemoAuth(SITE_USER);
    return (
      <SitePage
        catalogUrl={SAMPLE_CATALOG_URL}
        fetch={sampleFetch}
        auth={auth}
        portal={portal}
        portalHref="#portal"
        home
        mapHref="#map"
        notificationsHref="#notifications"
        current="datasets"
        inside
      >
        <h1 className="rgl-portal__title">Add data</h1>
        <p className="rgl-muted">Your page's content goes here, under the same bar as the portal and the map.</p>
      </SitePage>
    );
  },
};

/**
 * Organization > Site: the site's name (bar and browser tab), logo, tab icon and accent colour. The bar above previews
 * the draft as you edit; Save makes it everyone's.
 */
export const SiteBrand: Story = {
  name: "Site brand editor",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal({ ...sampleSeed(), latency: 0 }), []);
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <PortalProvider adapter={portal}>
          <SiteBar links={[{ label: "Catalog", href: "#datasets" }]} />
          <main style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
            <SiteEditor />
          </main>
        </PortalProvider>
      </PortolanProvider>
    );
  },
};

/**
 * Organization > Site > Basemaps: the organization's own basemaps (an address, or an uploaded `.pmtiles` file), a
 * preview of each, and whether the public basemaps are offered. Maps then open on the default chosen under Maps.
 */
export const SiteBasemaps: Story = {
  name: "Site basemaps",
  render: function Render() {
    const portal = useMemo(() => {
      const seed = sampleSeed();
      return createMemoryPortal({
        ...seed,
        latency: 0,
        featured: {
          items: [],
          groups: [],
          ...seed.featured,
          map: {
            allowOnlineBasemaps: false,
            basemap: "city",
            basemaps: [
              { id: "city", title: "City", url: "/basemaps/city.pmtiles", flavor: "grayscale" },
              { id: "aerial", title: "Aerial photos", url: "https://tiles.example.gov/aerial/{z}/{x}/{y}.jpg", attribution: "Example county" },
            ],
          },
        },
      });
    }, []);
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <PortalProvider adapter={portal}>
          <main style={{ maxWidth: 900, margin: "0 auto" }}>
            <SiteSettings />
          </main>
        </PortalProvider>
      </PortolanProvider>
    );
  },
};

/**
 * Organization > Status: usage, and one health card: the catalog's grade on the five areas of the Portolan catalog
 * rubric a program can check, with the last check's findings under the area each counts against.
 */
export const CatalogHealth: Story = {
  name: "Catalog health",
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal({ ...fullSeed(), latency: 0 }), []);
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <PortalProvider adapter={portal}>
          <main style={{ maxWidth: 900, margin: "0 auto" }}>
            <CatalogPanel />
          </main>
        </PortalProvider>
      </PortolanProvider>
    );
  },
};

/** Account, with Edit profile: name and picture. */
export const Account: Story = {
  name: "Account settings",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal({ ...sampleSeed(), latency: 0 }), []);
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <PortalProvider adapter={portal}>
          <main style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
            <AccountSettings title="Account" />
          </main>
        </PortalProvider>
      </PortolanProvider>
    );
  },
};

/** A catalog's numbers as tiles (not on the Home page; for pages of your own). */
export const CatalogNumbers: Story = {
  name: "Catalog numbers (HomeStats)",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    function Stats() {
      const { collections } = usePortolan();
      return <HomeStats collections={collections} />;
    }
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <div className="rgl-hero" style={{ padding: 32 }}>
          <Stats />
        </div>
      </PortolanProvider>
    );
  },
};

/**
 * Organization with everything a deploy adds: Members, Roles, Access, Site (grouped as Identity, Pages and Maps),
 * Status (usage and health) and Activity.
 */
export const OrganizationSettings: Story = {
  name: "Organization settings",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal(fullSeed()), []);
    const auth = useDemoAuth(SITE_USER, true);
    return (
      <CatalogPortalApp
        catalogUrl={SAMPLE_CATALOG_URL}
        fetch={sampleFetch}
        auth={auth}
        portal={portal}
        home
        addHref="#add"
        updateHref={(id) => `#add?update=${encodeURIComponent(id)}`}
      />
    );
  },
};
