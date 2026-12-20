// The sample organization behind the portal stories: people in every role, groups, shared items and a deploy's extras,
// in a memory portal. Switch who is signed in with SignedInAs to see what each role gets.
import { useMemo, useState, type ReactNode } from "react";
import {
  createMemoryPortal,
  PortalProvider,
  SegmentedControl,
  useDemoAuth,
  usePortal,
  type AuthAdapter,
  type AuthUser,
  type MemoryPortal,
  type MemoryPortalSeed,
} from "../../src";

export const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** A small organization: one of each role, groups of every kind, and items shared in different ways. */
export function sampleSeed(): MemoryPortalSeed {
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
export function fullSeed(): MemoryPortalSeed {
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
          requirement: "Give the asset a title and a description that tell a reader what the file holds.",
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

export function usePortalDemo(): MemoryPortal {
  return useMemo(() => createMemoryPortal(sampleSeed()), []);
}

export const PEOPLE = [
  { value: "ada", label: "Administrator" },
  { value: "pat", label: "Publisher" },
  { value: "cora", label: "Contributor" },
  { value: "vic", label: "Viewer" },
  { value: "none", label: "Signed out" },
];

/** Switch who is signed in, to see what each role gets. */
export function SignedInAs({ portal }: { portal: MemoryPortal }) {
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

export function Frame({ portal, children }: { portal: MemoryPortal; children: ReactNode }) {
  return (
    <PortalProvider adapter={portal}>
      <div style={{ display: "grid", gap: 24, maxWidth: 1040, fontFamily: "system-ui, sans-serif" }}>
        <SignedInAs portal={portal} />
        {children}
      </div>
    </PortalProvider>
  );
}

/** The sample organization with a maintenance banner that people may not close. */
export function bannerSeed(): MemoryPortalSeed {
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

export const SITE_USER: AuthUser = { id: "ada", name: "Ada Okafor", email: "ada@example.org", roles: ["administrator"] };

/**
 * The demo sign-in and the memory portal as one: the portal answers as whoever is signed in, and as a visitor while
 * nobody is. Paired by hand, a page can show "Sign in" while the portal still acts as the administrator it was seeded
 * with, and offers a visitor what only a member may do.
 */
export function useDemoSite(seed: () => MemoryPortalSeed, startSignedIn = false): { portal: MemoryPortal; auth: AuthAdapter } {
  const [portal] = useState(() => createMemoryPortal({ ...seed(), signedIn: startSignedIn ? SITE_USER.id : null }));
  const demo = useDemoAuth(SITE_USER, startSignedIn);
  const auth = useMemo<AuthAdapter>(
    () => ({
      ...demo,
      signIn: () => {
        portal.signInAs(SITE_USER.id);
        demo.signIn();
      },
      signOut: () => {
        portal.signInAs(null);
        demo.signOut();
      },
    }),
    [demo, portal],
  );
  return { portal, auth };
}
