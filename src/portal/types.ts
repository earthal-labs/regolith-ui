// The portal model: who someone is in an organization, what they may do, the groups they belong to, who an item is
// shared with, and what the home page features. Modelled on the usual web GIS organization, roles, groups and sharing,
// kept small and provider-neutral: a backend implements PortalAdapter, and every portal component reads it.

import type { BasemapSpec } from "../catalog/basemaps";
import type { LocalText } from "../i18n/core";

/**
 * Something a role allows. Built-in privileges are below; a backend may add its own strings, and components ignore
 * the ones they don't know.
 */
export type Privilege =
  /** Add items (datasets) to the catalog. */
  | "content:create"
  /** Edit, share and delete one's own items. */
  | "content:edit-own"
  /** Edit, share and delete anyone's items. */
  | "content:edit-any"
  /** Share items with groups one belongs to. */
  | "share:groups"
  /** Share items with the whole organization (everyone signed in). */
  | "share:org"
  /** Share items with everyone, signed in or not. */
  | "share:public"
  /** Join groups that are open, and see groups shared with the organization. */
  | "groups:join"
  /** Create groups. */
  | "groups:create"
  /** Change or delete any group, and see every group. */
  | "groups:manage-any"
  /** See the organization's members. */
  | "members:view"
  /** Invite members, change their roles, disable or remove them. */
  | "members:manage"
  /** Change organization settings: featured items and groups, the home page. */
  | "portal:configure"
  // Any other string a backend defines.
  | (string & {});

export interface PortalRole {
  /** Stable id, e.g. "viewer", "publisher". */
  id: string;
  title: string;
  description?: string;
  privileges: Privilege[];
}

export type MemberStatus = "active" | "invited" | "disabled";

/** A member of the organization. */
export interface PortalUser {
  id: string;
  name?: string;
  email?: string;
  imageUrl?: string;
  /** A PortalRole id. */
  role: string;
  status: MemberStatus;
  /** ISO time the person joined (or was invited). */
  created?: string;
  /** ISO time of the last sign-in, if the backend knows it. */
  lastSeen?: string;
}

/** What someone may change about themselves on the Account page. */
export interface ProfileEdit {
  name?: string;
  /** An https address, or null for initials. */
  imageUrl?: string | null;
}

/** The signed-in person as the portal sees them: their membership, what they may do, and their groups. */
export interface PortalSelf extends PortalUser {
  privileges: Privilege[];
  /** Ids of the groups they belong to. */
  groups: string[];
}

/**
 * Who can see something, from narrowest to widest. "private" is only its owner (an item) or only its members (a
 * group); "org" is everyone signed in to the organization; "public" is everyone.
 */
export type Access = "private" | "org" | "public";

/** How people get into a group. */
export type JoinPolicy = "invite" | "open";

export interface PortalGroup {
  id: string;
  title: string;
  /** One line for cards. */
  summary?: string;
  /** Longer text for the group page. Plain text: render it as text. */
  description?: string;
  thumbnailUrl?: string;
  /** User id of the owner. */
  owner: string;
  /** Who can find the group. Members always can. */
  access: Access;
  join: JoinPolicy;
  tags?: string[];
  created?: string;
  memberCount?: number;
  /** Items shared with the group that the current user can see. */
  itemCount?: number;
}

export type GroupRole = "owner" | "manager" | "member";

export interface GroupMember {
  user: Pick<PortalUser, "id" | "name" | "email" | "imageUrl">;
  role: GroupRole;
}

/** Who an item is shared with. Groups add to the access level: "private" plus two groups means those groups only. */
export interface ItemSharing {
  /** User id of the owner. */
  owner: string;
  access: Access;
  /** Group ids. Only the groups the current user can see are listed. */
  groups: string[];
  /**
   * True when sharing only decides who finds the item (catalogs, search, Home), and its files stay open to anyone with
   * a link to them. The share dialog says so when the item isn't public. Left out: the backend protects what it hides.
   */
  filesPublic?: boolean;
  /**
   * True when the item's files open only for the people it is shared with, false when they could but don't. Left out
   * when the backend can't protect files, and the share dialog then offers no choice.
   */
  protectFiles?: boolean;
  /** True while the backend is moving the item's files after a change of protectFiles. */
  filesMoving?: boolean;
  /** True when the last move of its files didn't finish: saving again tries again. */
  filesFailed?: boolean;
}

/** An item's owner as item pages show them. */
export interface ItemOwner {
  id: string;
  name?: string;
  imageUrl?: string;
}

/** A new thumbnail for an item: the image's MIME type and its bytes as base64. */
export interface ThumbnailUpload {
  contentType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
  data: string;
}

/** What the home page features, in order. */
export interface FeaturedContent {
  /** Item (collection) ids. Older sites featured items directly; the editor now features groups, and these still show. */
  items: string[];
  /** Group ids. Their items are what Home and Datasets feature. */
  groups: string[];
  /**
   * Read only, filled in by the backend: each featured group's items that the reader may see, so a signed-out visitor's
   * Home can show them. Ignored when saving.
   */
  groupItems?: Record<string, string[]>;
  /** The home page's own text and look. Left out of a save, the current one is kept. */
  home?: HomeContent;
  /** The site's own name, logo, favicon and accent colour. Left out of a save, the current one is kept. */
  site?: SiteBrand;
  /** Who publishes the site, as the catalog names its host. Left out of a save, the current one is kept. */
  profile?: OrganizationProfile;
  /** How maps open. Left out of a save, the current one is kept. */
  map?: MapDefaults;
  /** Links along the foot of the site's pages (terms, privacy, accessibility). Left out of a save, the current ones are kept. */
  footer?: FooterLink[];
  /**
   * A notice under the site bar on every page (planned maintenance, an outage, news). Everyone reads it while it is on;
   * only administrators get it back while it is off. Left out of a save, the current one is kept.
   */
  banner?: BannerContent;
  /** The site's own words for its error pages, by kind. Empty ones keep the library's. Left out of a save, the current ones are kept. */
  errors?: ErrorPagesText;
}

/**
 * The error pages a site shows, with the HTTP status each stands for: `notFound` (404: missing, or not shared with the
 * visitor; the same page for both, so a link gives nothing away), `signIn` (401: a page only members can open),
 * `noAccess` (403: a page the visitor's role doesn't include, such as Organization) and `error` (500: the catalog or
 * the site's server couldn't be reached).
 */
export type ErrorPageKind = "notFound" | "signIn" | "noAccess" | "error";

/** An administrator's words for one error page. Plain text. */
export interface ErrorPageText {
  /** The heading, at most 80 characters. */
  title?: string;
  /** One or two sentences under it, at most 280 characters. */
  message?: string;
}

export type ErrorPagesText = Partial<Record<ErrorPageKind, ErrorPageText>>;

/** How serious a site banner is: its colour and icon. */
export type BannerTone = "info" | "warning" | "critical";

/** The organization-wide banner an administrator writes on Organization > Site. */
export interface BannerContent {
  /** Shown only while true. Off, the words are kept for next time. */
  enabled?: boolean;
  /** Plain text, one or two sentences (at most 280 characters). */
  message: string;
  /** Default "info". */
  tone?: BannerTone;
  /** A link after the message, e.g. "Details" to a status page. */
  link?: FooterLink;
  /** ISO 8601 time to start showing it. Default: at once. */
  starts?: string;
  /** ISO 8601 time to stop showing it. Default: until turned off. */
  ends?: string;
  /** People may close it for themselves; it comes back when its words change. Default true. */
  dismissible?: boolean;
}

/** The organization as the publisher of the catalog: a deploy may write it into the catalog as its host provider. */
export interface OrganizationProfile {
  /** The organization's name, e.g. "City of Example". */
  name?: string;
  /** A contact address for questions about the data. */
  email?: string;
  /** The organization's own website. */
  url?: string;
  /** How to credit the organization's data, shown on item pages when a dataset gives none. */
  credit?: string;
}

/** Where and how maps open. */
export interface MapDefaults {
  /** The id of the basemap maps open on. Default: the first public one, else the first offered. */
  basemap?: string;
  /** The organization's own basemaps, offered before the public ones. */
  basemaps?: BasemapSpec[];
  /** Offer the public basemaps and let maps reach outside basemap services. Default true. */
  allowOnlineBasemaps?: boolean;
  /** The area maps open on, west, south, east, north. Default: the area of the catalog's data. */
  bbox?: [number, number, number, number];
  /** Measurements and scales. Default "metric". */
  units?: "metric" | "imperial";
}

export interface FooterLink {
  label: string;
  /** An https address, a mailto: address or a path on this site. */
  href: string;
}

/** Organization rules only administrators see and change ("portal:configure"). */
export interface OrganizationSettings {
  /**
   * People whose verified email is at one of these domains (e.g. "example.gov") join on their first sign-in, with the
   * default role. Empty: invitation only.
   */
  joinDomains?: string[];
  /** The role invitations start with and people joining by domain get. Default "viewer". */
  defaultRole?: string;
  /** Who a new item is shared with at first. Default "private". */
  defaultAccess?: Access;
  /** The licence new datasets start with: an SPDX id, "proprietary" or "other". */
  defaultLicense?: string;
  /**
   * Catalog check rules (e.g. "PTL-PRO-002") an administrator has looked at and accepted for this catalog. Status
   * lists their findings apart and leaves them out of its counts.
   */
  acceptedFindings?: string[];
}

/** Something that happened in the organization, for its activity log. */
/** One of the signed-in person's access tokens (PortalAdapter.listTokens). The secret itself is never listed. */
export interface AccessToken {
  id: string;
  /** What the person called it, e.g. "Nightly sync". */
  name: string;
  /** ISO times. */
  created: string;
  expires: string;
}

/** A token just made: `token` is the secret, shown this once. */
export interface NewAccessToken extends AccessToken {
  token: string;
}

/** Signed file links (PortalAdapter.fileLinks): add `query` to a file's address. */
export interface FileLinks {
  /** Query string (without "?") that signs any file of the item, e.g. "Policy=...&Signature=...&Key-Pair-Id=...". */
  query: string;
  /** ISO time the links stop working. */
  expires: string;
}

export interface ActivityEntry {
  /** ISO time. */
  at: string;
  /** What happened, e.g. "member.invite", "item.delete". See ACTIVITY_LABELS for the built-in ones. */
  action: ActivityAction;
  /** Who did it: their user id and name as it was then. */
  actor?: { id: string; name?: string };
  /** What it happened to: an id and a name as it was then. */
  target?: { id: string; name?: string; kind?: "user" | "group" | "item" | "role" | "site" };
  /** A short extra, e.g. the new role or the version restored. */
  detail?: string;
}

export type ActivityAction =
  | "member.invite"
  | "member.join"
  | "member.role"
  | "member.disable"
  | "member.enable"
  | "member.remove"
  | "account.delete"
  | "group.create"
  | "group.delete"
  | "item.add"
  | "item.update"
  | "item.edit"
  | "item.share"
  | "item.owner"
  | "item.restore"
  | "item.links"
  | "token.create"
  | "token.revoke"
  | "item.style"
  | "item.delete"
  | "role.save"
  | "role.delete"
  | "site.change"
  | "settings.change"
  | (string & {});

/** One version of a dataset, from its Portolan versions.json. */
export interface ItemVersion {
  version: string;
  /** ISO time. */
  created: string;
  /** File names that changed in this version. */
  changes: string[];
  /** Bytes of every file in the version. */
  size?: number;
  message?: string;
  breaking?: boolean;
  current?: boolean;
}

/** A style an owner saves from the symbology panel, written to the catalog as a Portolan style asset. */
export interface SavedStyle {
  /** The style's name, e.g. "By population". */
  title: string;
  /** The symbology as `regolith:symbology` holds it. */
  symbology: unknown;
  /** Make it the style maps open with. Default true. */
  default?: boolean;
  /**
   * The layers as drawn, as a MapLibre style whose sources point at the collection's files relative to
   * `styles/<name>.json` (styleFromMap). Vector collections only; the backend saves it as the style asset's file.
   */
  style?: unknown;
}

/** One finding of a catalog check (Portolan's `check`). */
export interface HealthFinding {
  severity: "error" | "warning" | "info";
  /** The rule's id, e.g. "PTL-LIC-001". */
  rule?: string;
  message: string;
  /** How to fix it, when the checker says. */
  fix?: string;
  /** The dataset (collection id) it is about, or none for the catalog itself. */
  dataset?: string;
  /** The rule in plain words, when the checker says (Portolan's validator gives one per rule). */
  requirement?: string;
  /** Who can fix it: the checker itself ("auto"), the publisher following the fix ("instruct"), or someone else ("external"). */
  remediation?: "auto" | "instruct" | "external";
}

export interface HealthReport {
  /** ISO time of the check, or null when it has never run. */
  checked: string | null;
  /** "running" while a check is under way. */
  state: "idle" | "running" | "failed";
  findings: HealthFinding[];
  /** Why the last check failed, fit to show. */
  error?: string;
}

/** How much the organization holds. Any field may be missing. */
export interface UsageReport {
  datasets?: number;
  maps?: number;
  members?: number;
  groups?: number;
  /** Bytes the catalog's files take. */
  storageBytes?: number;
  /** A link to the hosting account's bills. */
  billingHref?: string;
}

/** How the site presents itself on every page. Every field is optional; empty ones keep the deploy's or the catalog's. */
export interface SiteBrand {
  /** The site's name: the site bar and the browser tab. Default: the app's `title`, then the catalog's title. */
  name?: string;
  /** Logo before the name in the site bar: an https URL, a path on this site, or a small data: image. */
  logo?: string;
  /** The browser tab's icon, the same kinds of address as the logo. */
  favicon?: string;
  /** Accent colour (#rrggbb) for buttons, links, focus rings and the Home band. Darkened as needed to stay readable. */
  accent?: string;
  /**
   * The language a translated catalog opens in for visitors who haven't picked one: `"auto"` (default) follows the
   * visitor's browser, or a tag such as `de`.
   */
  language?: string;
  /** Show the site bar's language menu when there is more than one language to pick. Default true. */
  languageMenu?: boolean;
  /** Interface languages offered in the menu (tags). Default: all of them. */
  languages?: string[];
}

/**
 * What an app's Home says until an administrator designs it: `HomeContent` whose `title` and `tagline` may be given once
 * or once per interface language (`{ en: "Start exploring.", de: "Entdecken Sie los." }`), so the first page of a fresh
 * site reads in the visitor's language.
 */
export interface HomeDefaults extends Omit<HomeContent, "title" | "tagline"> {
  title?: LocalText;
  tagline?: LocalText;
}

/** The home page an administrator designs: one screen, no scrolling. Every field is optional. */
export interface HomeContent {
  /** The big heading. Default: the catalog's title. */
  title?: string;
  /** One or two sentences under it. Default: the catalog's description, first sentence. */
  tagline?: string;
  /** Background picture: an https URL or a path on this site. Default: the map-like dark band. */
  image?: string;
  /** Where the text sits. Default "start". */
  align?: "start" | "center";
  /** Show the dataset search. Default true. */
  search?: boolean;
  /** Show up to four featured datasets along the bottom. Default true. */
  featured?: boolean;
}

export interface UserQuery {
  /** Matches name or email. */
  query?: string;
  role?: string;
  status?: MemberStatus;
}

export interface GroupQuery {
  query?: string;
  /** Only groups the current user belongs to. */
  member?: boolean;
}

export interface NewGroup {
  title: string;
  summary?: string;
  description?: string;
  thumbnailUrl?: string;
  access: Access;
  join: JoinPolicy;
  tags?: string[];
}

export interface Invitation {
  email: string;
  name?: string;
  role: string;
}

/** What became of one invitation in a bulk invite: the new member, or why it wasn't sent. */
export type InviteOutcome =
  | { email: string; ok: true; user: PortalUser }
  /** `message` is fit to show; `status` is the HTTP-like status (409: already a member or invited). */
  | { email: string; ok: false; message: string; status?: number };

/**
 * What a portal backend provides. Every list it returns holds only what the current user may see: a group or item
 * someone can't see is left out entirely, never returned with a flag. The library's components decide what to show;
 * the backend decides what is allowed and must check every call itself.
 *
 * Methods reject with a PortalError (or any Error) whose message is fit to show to the person.
 */
export interface PortalAdapter {
  /** The signed-in person, or null when nobody is (or they aren't a member). */
  me(): Promise<PortalSelf | null>;
  roles(): Promise<PortalRole[]>;

  listUsers(query?: UserQuery): Promise<PortalUser[]>;
  inviteUser(invitation: Invitation): Promise<PortalUser>;
  /**
   * Invite several people in one call (at most 100; send more in several calls). Each invitation succeeds or fails on
   * its own, in order. Optional: without it, BulkInviteDialog calls inviteUser once per person.
   */
  inviteUsers?(invitations: Invitation[]): Promise<InviteOutcome[]>;
  updateUser(id: string, patch: { role?: string; status?: Exclude<MemberStatus, "invited"> }): Promise<PortalUser>;
  removeUser(id: string): Promise<void>;
  /**
   * The signed-in person leaves the organization for good: their membership and group places go, and the deploy
   * deletes their sign-in too where it owns it. Refused while they own items or groups, or are the last administrator.
   * Optional: without it, Settings offers no Delete account.
   */
  deleteAccount?(): Promise<void>;
  /**
   * The signed-in person changes how they appear: their name, and their picture as an https address (null clears it,
   * back to initials). Optional: without it, Account offers no Edit profile.
   */
  updateMe?(patch: ProfileEdit): Promise<PortalSelf>;

  listGroups(query?: GroupQuery): Promise<PortalGroup[]>;
  /** Null when it doesn't exist or the user can't see it: the two must look the same. */
  getGroup(id: string): Promise<PortalGroup | null>;
  createGroup(group: NewGroup): Promise<PortalGroup>;
  updateGroup(id: string, patch: Partial<NewGroup>): Promise<PortalGroup>;
  deleteGroup(id: string): Promise<void>;
  groupMembers(id: string): Promise<GroupMember[]>;
  addGroupMembers(id: string, userIds: string[]): Promise<GroupMember[]>;
  setGroupMemberRole(id: string, userId: string, role: Exclude<GroupRole, "owner">): Promise<GroupMember[]>;
  removeGroupMember(id: string, userId: string): Promise<GroupMember[]>;
  /** Join an open group. */
  joinGroup(id: string): Promise<void>;
  leaveGroup(id: string): Promise<void>;
  /** Ids of the items shared with a group that the user can see. */
  groupItems(id: string): Promise<string[]>;

  /** Null when the item doesn't exist or the user may not see its sharing. */
  getSharing(itemId: string): Promise<ItemSharing | null>;
  setSharing(itemId: string, sharing: Pick<ItemSharing, "access" | "groups" | "protectFiles"> & { shareLayers?: boolean }): Promise<ItemSharing>;
  /** Ids of the items the current user owns. */
  myItems(): Promise<string[]>;
  /**
   * Who owns an item, as anyone who may see it sees them: their id and public name. Null when the portal has no record
   * of the item or it isn't shared with the caller. Optional: without it, item pages name the catalog's publisher.
   */
  getItemOwner?(itemId: string): Promise<ItemOwner | null>;
  /**
   * Every owner the caller may see at once, by item id: what cards and item pages name as an item's owner, so the name
   * shown is the member's own. Optional: without it, cards name the catalog's publisher.
   */
  listItemOwners?(): Promise<Record<string, ItemOwner>>;
  /**
   * Give an item to another active member ("content:edit-any"). An item the portal has no record of yet (published
   * straight to the catalog) gets one, public like before. Optional: without it, item pages offer no Change owner.
   */
  setItemOwner?(itemId: string, userId: string): Promise<ItemSharing>;
  /**
   * Replace a dataset's thumbnail with an image (PNG, JPEG, WebP or GIF, base64, at most 1 MB). Allowed to whoever may
   * edit its details. Optional: without it, Edit details has no Thumbnail field.
   */
  updateItemThumbnail?(itemId: string, image: ThumbnailUpload): Promise<void>;

  getFeatured(): Promise<FeaturedContent>;
  setFeatured(featured: FeaturedContent): Promise<FeaturedContent>;
  /**
   * Keep a basemap file (a `.pmtiles` extract) for Organization > Site > Basemaps and return the address maps load it
   * from (a path on this site or an https URL). Administrators only ("portal:configure"). Optional: without it,
   * basemaps are added by address only. `onProgress` gets 0 to 1 while the file uploads.
   */
  uploadBasemap?(file: File, onProgress?: (fraction: number) => void): Promise<string>;

  /**
   * Save a dataset's details to the catalog (its collection's title, `regolith:summary`, description, `regolith:terms`,
   * `regolith:acknowledgements`, keywords and licence). Allowed to its owner with "content:edit-own" and to anyone with
   * "content:edit-any". Optional: without it, item pages offer no Edit for datasets. Web maps save through WebMapAdapter.
   */
  updateItemDetails?(itemId: string, details: ItemDetailsEdit): Promise<void>;

  /** Organization rules (portal:configure). Optional: without them, Organization has no Access tab. */
  getSettings?(): Promise<OrganizationSettings>;
  setSettings?(settings: OrganizationSettings): Promise<OrganizationSettings>;
  /** Add or change a custom role (portal:configure). A new role leaves `id` empty. Built-in roles don't change. */
  saveRole?(role: PortalRole): Promise<PortalRole>;
  /** Delete a custom role nobody holds (portal:configure). */
  deleteRole?(id: string): Promise<void>;
  /**
   * The signed-in person's access tokens, for scripts and tools that can't sign in: each acts as the person until it
   * runs out or is revoked. Optional (all three): without them, the Account page has no Access tokens section.
   */
  listTokens?(): Promise<AccessToken[]>;
  /** Make a token lasting `days`; the answer carries the secret, once. */
  createToken?(token: { name: string; days: number }): Promise<NewAccessToken>;
  /** Revoke one of the person's tokens: it stops working at once. */
  revokeToken?(id: string): Promise<void>;
  /**
   * Signed links to a protected item's files (ItemSharing.protectFiles), for tools that can't sign in: a query string
   * that opens any of the item's files until `expires`, `days` from now. Allowed to anyone who may see the item.
   * Optional: without it, item pages offer no "Links for desktop tools".
   */
  fileLinks?(itemId: string, days: number): Promise<FileLinks>;
  /**
   * The organization's activity, newest first (portal:configure), from `since` (an ISO time) when given. Optional:
   * without it, Organization has no Activity tab.
   */
  listActivity?(options?: { since?: string }): Promise<ActivityEntry[]>;

  /**
   * Delete a dataset from the catalog: its files, its place in the catalog and its sharing. Allowed to its owner and
   * to "content:edit-any". Optional: without it, item pages offer no Delete for datasets.
   */
  deleteItem?(itemId: string): Promise<void>;
  /** Put a dataset back as it was at one of its versions (ItemVersion.version). Optional: without it, History has no Restore. */
  restoreItemVersion?(itemId: string, version: string): Promise<void>;
  /** Save a style to the dataset in the catalog. Optional: without it, the symbology panel only copies the style. */
  saveItemStyle?(itemId: string, style: SavedStyle): Promise<void>;

  /** The last catalog check (portal:configure). Optional: without it, Organization > Catalog has no Health section. */
  catalogHealth?(): Promise<HealthReport>;
  /** Start a new check. Resolves when it has started; poll catalogHealth until its state isn't "running". */
  checkCatalog?(): Promise<HealthReport>;
  /** What the organization holds (portal:configure). */
  usage?(): Promise<UsageReport>;
}

/**
 * The details an editor changes on an item. Absent fields stay as they are; null (or an empty string) clears one. Text
 * fields other than the title and summary are Markdown.
 */
export interface ItemDetailsEdit {
  title?: string;
  /** One or two plain sentences (`regolith:summary`), up to 300 characters. */
  summary?: string | null;
  /** STAC `description`, Markdown. */
  description?: string | null;
  /** `regolith:terms`, Markdown: conditions beyond the licence. */
  terms?: string | null;
  /** `regolith:acknowledgements`, Markdown. */
  acknowledgements?: string | null;
  /** STAC `keywords`. */
  keywords?: string[];
  /** STAC `license`: an SPDX id, "proprietary" or "other". */
  license?: string;
}

/** A layer of a web map that isn't shared as widely as the map would be (PortalError.layers). */
export interface NarrowerLayer {
  id: string;
  title?: string;
  access: Access;
}

/** An error with a message fit to show, and the HTTP-like status that caused it. */

export class PortalError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
    /** Set when a web map can't be shared wider than its layers: the layers that are shared more narrowly. */
    readonly layers?: NarrowerLayer[],
  ) {
    super(message);
    this.name = "PortalError";
  }
}
