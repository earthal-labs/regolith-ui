import type { Meta, StoryObj } from "@storybook/react-vite";
import { Share2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import {
  BulkInviteDialog,
  CatalogExplorerApp,
  CatalogPortalApp,
  SitePage,
  useDemoAuth,
  type AuthUser,
  Can,
  FeaturedEditor,
  HomeStats,
  usePortolan,
  SiteBar,
  SiteEditor,
  AccountSettings,
  FileDrop,
  GroupMembers,
  GroupsBrowser,
  MembersTable,
  Notice,
  PortalProvider,
  ProgressBar,
  SegmentedControl,
  ShareDialog,
  Stepper,
  createMemoryPortal,
  usePortal,
  type MemoryPortal,
  type MemoryPortalSeed,
  type PortalGroup,
} from "../src";
import { CapIcon } from "../src/ui/CapIcon";
import { SAMPLE_CATALOG_URL, sampleFetch } from "./sampleCatalog";
import { PortolanProvider, createMemoryWebMaps } from "../src";

const meta = { title: "Portal", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** A small organization: one of each role, groups of every kind, and items shared in different ways. */
function sampleSeed(): MemoryPortalSeed {
  return {
    signedIn: "ada",
    latency: 250,
    users: [
      { id: "ada", name: "Ada Okafor", email: "ada@example.org", role: "administrator", status: "active", lastSeen: days(0) },
      { id: "pat", name: "Pat Lindqvist", email: "pat@example.org", role: "publisher", status: "active", lastSeen: days(1) },
      { id: "cora", name: "Cora Mendes", email: "cora@example.org", role: "contributor", status: "active", lastSeen: days(6) },
      { id: "vic", name: "Vic Tran", email: "vic@example.org", role: "viewer", status: "active", lastSeen: days(41) },
      { id: "sam", email: "sam@example.org", role: "viewer", status: "invited", created: days(2) },
      { id: "dee", name: "Dee Harper", email: "dee@example.org", role: "publisher", status: "disabled", lastSeen: days(200) },
    ],
    groups: [
      {
        id: "planning",
        title: "Planning department",
        summary: "Zoning, parcels and permits for the planning team.",
        owner: "pat",
        access: "org",
        join: "invite",
        tags: ["planning", "parcels"],
        members: [
          { userId: "cora", role: "manager" },
          { userId: "vic", role: "member" },
        ],
      },
      {
        id: "heat",
        title: "Heat response",
        summary: "Summer heat forecasts and cooling-centre maps.",
        owner: "ada",
        access: "public",
        join: "open",
        tags: ["weather", "health"],
        members: [{ userId: "pat", role: "member" }],
      },
      {
        id: "board",
        title: "Board drafts",
        summary: "Work in progress before it goes public.",
        owner: "ada",
        access: "private",
        join: "invite",
      },
    ],
    items: {
      "us-counties": { owner: "pat", access: "public", groups: ["heat"] },
      parcels: { owner: "pat", access: "private", groups: ["planning"] },
      "heat-index": { owner: "ada", access: "org", groups: ["heat", "board"] },
      // The sample catalog's datasets, owned and shared in different ways.
      "weather/hrrr-temperature": { owner: "ada", access: "public", groups: ["heat"] },
      "weather/wind-gusts": { owner: "pat", access: "public", groups: [] },
      "boundaries/heat-index-blocks": { owner: "ada", access: "public", groups: ["heat", "planning"] },
      "boundaries/counties": { owner: "pat", access: "public", groups: ["planning"] },
      "earth-observation/land-cover": { owner: "pat", access: "public", groups: [] },
    },
    featured: { items: ["us-counties", "weather/hrrr-temperature", "boundaries/heat-index-blocks"], groups: ["heat"] },
  };
}

/** The sample organization with what a deploy adds: settings, activity, the site profile and footer, dataset extras. */
function fullSeed(): MemoryPortalSeed {
  const seed = sampleSeed();
  const at = (d: number, h = 0) => new Date(Date.now() - d * 86_400_000 - h * 3_600_000).toISOString();
  return {
    ...seed,
    latency: 0,
    settings: { joinDomains: ["example.org"], defaultRole: "contributor", defaultAccess: "org", defaultLicense: "CC-BY-4.0" },
    featured: {
      ...seed.featured!,
      profile: { name: "City of Example", email: "data@example.org", url: "https://example.org", credit: "Data: City of Example" },
      map: { basemap: "positron", units: "imperial" },
      footer: [
        { label: "Terms of use", href: "/terms" },
        { label: "Privacy", href: "/privacy" },
        { label: "Accessibility", href: "/accessibility" },
        { label: "Contact", href: "mailto:data@example.org" },
      ],
    },
    activity: [
      {
        at: at(9),
        action: "group.create",
        actor: { id: "pat", name: "Pat Lindqvist" },
        target: { id: "planning", name: "Planning department", kind: "group" },
      },
      {
        at: at(6),
        action: "member.invite",
        actor: { id: "ada", name: "Ada Okafor" },
        target: { id: "sam", name: "sam@example.org", kind: "user" },
        detail: "Viewer",
      },
      { at: at(4), action: "item.add", actor: { id: "pat", name: "Pat Lindqvist" }, target: { id: "boundaries/counties", kind: "item" } },
      {
        at: at(2),
        action: "member.role",
        actor: { id: "ada", name: "Ada Okafor" },
        target: { id: "cora", name: "Cora Mendes", kind: "user" },
        detail: "Contributor",
      },
      { at: at(1), action: "item.update", actor: { id: "pat", name: "Pat Lindqvist" }, target: { id: "weather/hrrr-temperature", kind: "item" } },
      { at: at(0, 3), action: "item.restore", actor: { id: "ada", name: "Ada Okafor" }, target: { id: "weather/wind-gusts", kind: "item" }, detail: "1.0.1" },
      { at: at(0, 1), action: "member.join", actor: { id: "lee", name: "Lee Park" }, target: { id: "lee", name: "Lee Park", kind: "user" } },
    ],
    extras: {
      usage: { datasets: 12, maps: 3, members: 6, groups: 3, storageBytes: 2_480_000_000, billingHref: "https://example.org/billing" },
      findings: [
        {
          severity: "error",
          rule: "PTL-LIC-001",
          message: "The collection has no licence.",
          fix: "Set a licence on its item page.",
          dataset: "weather/wind-gusts",
        },
        ...["boundaries/counties", "weather/hrrr-temperature", "weather/wind-gusts"].map((dataset) => ({
          severity: "error" as const,
          rule: "PTL-PRV-001",
          message: "collection declares no providers",
          fix: 'add a providers array, e.g. [{"name": "Statistics Agency", "roles": ["producer", "host"]}]',
          dataset,
        })),
        ...[
          ["boundaries/counties", "counties"],
          ["boundaries/counties", "counties-tiles"],
          ["boundaries/counties", "thumbnail"],
          ["weather/hrrr-temperature", "data"],
        ].map(([dataset, key]) => ({
          severity: "warning" as const,
          rule: "PTL-AST-010",
          message: `asset '${key}' has no description`,
          fix: "add a 'description' that tells a reader what this file holds",
          dataset,
        })),
        { severity: "warning", rule: "PTL-VIZ-001", message: "geospatial collection has no asset with the 'thumbnail' role", dataset: "boundaries/counties" },
        {
          severity: "info",
          rule: "PTL-DOC-004",
          message: "Columns have no descriptions.",
          fix: "Describe the columns in the README.",
          dataset: "boundaries/heat-index-blocks",
        },
      ],
    },
  };
}

function usePortalDemo(): MemoryPortal {
  return useMemo(() => createMemoryPortal(sampleSeed()), []);
}

const PEOPLE = [
  { value: "ada", label: "Administrator" },
  { value: "pat", label: "Publisher" },
  { value: "cora", label: "Contributor" },
  { value: "vic", label: "Viewer" },
  { value: "none", label: "Signed out" },
];

/** Switch who is signed in, to see what each role gets. */
function SignedInAs({ portal }: { portal: MemoryPortal }) {
  const { refresh } = usePortal();
  const [who, setWho] = useState("ada");
  return (
    <SegmentedControl
      label="Signed in as"
      options={PEOPLE}
      value={who}
      onChange={(v) => {
        setWho(v);
        portal.signInAs(v === "none" ? null : v);
        refresh();
      }}
    />
  );
}

function Frame({ portal, children }: { portal: MemoryPortal; children: ReactNode }) {
  return (
    <PortalProvider adapter={portal}>
      <div style={{ display: "grid", gap: 24, maxWidth: 1040, fontFamily: "system-ui, sans-serif" }}>
        <SignedInAs portal={portal} />
        {children}
      </div>
    </PortalProvider>
  );
}

/**
 * The Groups page: My groups or all groups, search, and Create group for roles that may. Switch to the
 * Viewer: "Board drafts" (members only) disappears entirely, and so does the Create button.
 */
export const Groups: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    const [open, setOpen] = useState<PortalGroup | null>(null);
    return (
      <Frame portal={portal}>
        {open ? (
          <div style={{ display: "grid", gap: 16 }}>
            <button type="button" className="rgl-button" style={{ justifySelf: "start" }} onClick={() => setOpen(null)}>
              Back to groups
            </button>
            <h2 style={{ margin: 0 }}>{open.title}</h2>
            <GroupMembers groupId={open.id} />
          </div>
        ) : (
          <GroupsBrowser onOpenGroup={setOpen} />
        )}
      </Frame>
    );
  },
};

/** A group's members. Owners and managers add people, make managers and remove; members can leave; open groups can be joined. */
export const GroupMembersList: Story = {
  name: "Group members",
  render: function Render() {
    const portal = usePortalDemo();
    return (
      <Frame portal={portal}>
        <div style={{ maxWidth: 560 }}>
          <GroupMembers groupId="planning" />
        </div>
      </Frame>
    );
  },
};

/** The organization's members. Administrators see emails, change roles, invite, disable and remove; others see names and roles. */
export const Members: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    return (
      <Frame portal={portal}>
        <MembersTable />
        <Can privilege="members:view" fallback={<Notice>Sign in to see the organization's members.</Notice>} />
      </Frame>
    );
  },
};

/** Invite many people from a CSV file: a template, a check of every row before sending, then what happened. */
export const InviteFromCsv: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    const [open, setOpen] = useState(true);
    return (
      <Frame portal={portal}>
        <button type="button" className="rgl-button" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>
          Invite from CSV
        </button>
        <BulkInviteDialog open={open} onClose={() => setOpen(false)} />
      </Frame>
    );
  },
};

/**
 * Who an item is shared with. A Contributor can't share with everyone, so that option is off with the reason. Groups
 * the person can't see are never listed, and saving keeps any shares with them.
 */
export const Sharing: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    const [open, setOpen] = useState(true);
    return (
      <Frame portal={portal}>
        <div>
          <button type="button" className="rgl-button" onClick={() => setOpen(true)}>
            <CapIcon>
              <Share2 size={16} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">Share Parcels</span>
          </button>
        </div>
        <ShareDialog open={open} onClose={() => setOpen(false)} itemId="parcels" itemTitle="Parcels" />
      </Frame>
    );
  },
};

/** Stepper and FileDrop, the pieces of a multistep upload like Regolith's Add Data. */
export const MultistepUpload: Story = {
  name: "Stepper and FileDrop",
  render: function Render() {
    const [step, setStep] = useState(0);
    const [files, setFiles] = useState<File[]>([new File([new Uint8Array(4_200_000)], "parcels.zip"), new File([new Uint8Array(820_000)], "zoning.parquet")]);
    const steps = [
      { id: "source", label: "Source" },
      { id: "check", label: "Check" },
      { id: "details", label: "Details" },
      { id: "add", label: "Add" },
    ];
    return (
      <div style={{ display: "grid", gap: 24, maxWidth: 760, fontFamily: "system-ui, sans-serif" }}>
        <Stepper steps={steps} current={step} onStepClick={setStep} />
        <FileDrop
          files={files}
          onChange={setFiles}
          accept=".zip,.parquet,.geojson,.gpkg,.tif,.tiff,.csv"
          maxSize={5 * 1024 ** 3}
          hint="GeoParquet, GeoJSON, GeoPackage, zipped shapefiles, GeoTIFF or CSV. Up to 5 GB a file."
          renderFileStatus={(f) => (f.name === "parcels.zip" ? <ProgressBar label={`Uploading ${f.name}`} value={0.62} size="sm" hideLabel /> : null)}
        />
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="rgl-button" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            Back
          </button>
          <button type="button" className="rgl-button rgl-button--primary" disabled={step === steps.length - 1} onClick={() => setStep((s) => s + 1)}>
            Next
          </button>
        </div>
      </div>
    );
  },
};

/**
 * `CatalogPortalApp` with a `portal` and `home`: it opens on a one-screen Home page, designed on the Organization page
 * and the same for everyone; tabs Home, Datasets, Map; the user menu holds Notifications, My content, Groups,
 * Organization and Settings for the pages this person's role can use. Item pages and their maps have the way back at
 * the bar's far left.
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
function bannerSeed(): MemoryPortalSeed {
  const seed = sampleSeed();
  return {
    ...seed,
    latency: 0,
    featured: {
      ...seed.featured!,
      banner: {
        enabled: true,
        tone: "warning",
        message: "Scheduled maintenance Saturday from 8 to 10 PM. Sign-in and uploads will be unavailable.",
        link: { label: "Details", href: "#status" },
        // This one stays: the administrator turned off "People can close it".
        dismissible: false,
      },
    },
  };
}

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

const SITE_USER: AuthUser = { id: "ada", name: "Ada Okafor", email: "ada@example.org", roles: ["administrator"] };

/**
 * The map under the same top bar as the portal: `portalHref` gives it the portal's tabs for this person's role, with Map
 * marked, and the same user menu. With `webMaps` it is a map viewer, and its Save controls sit in the same bar.
 */
export const MapWithSiteBar: Story = {
  name: "CatalogExplorerApp with the site bar",
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const portal = useMemo(() => createMemoryPortal({ ...sampleSeed(), latency: 0 }), []);
    const auth = useDemoAuth(SITE_USER);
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

/** The administrator's home page editor: feature public datasets and groups, in order. */
export const Featured: Story = {
  name: "Featured content editor",
  render: function Render() {
    const portal = usePortalDemo();
    return (
      <PortolanProvider catalogUrl={SAMPLE_CATALOG_URL} fetch={sampleFetch}>
        <Frame portal={portal}>
          <FeaturedEditor />
        </Frame>
      </PortolanProvider>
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
 * Organization with everything a deploy adds (v0.37): Members, Roles, Access, Site (with Organization, Maps and Footer
 * links), Catalog (usage and health) and Activity.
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

/** A dataset's page for its owner: History with Restore, and the More menu with Upload new version and Delete. */
export const DatasetLifecycle: Story = {
  name: "Dataset history and More menu",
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
        syncUrl={false}
        initialItem="weather/hrrr-temperature"
        addHref="#add"
        updateHref={(id) => `#add?update=${encodeURIComponent(id)}`}
      />
    );
  },
};
