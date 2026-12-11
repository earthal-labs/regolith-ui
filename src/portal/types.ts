// The portal model: who someone is in an organization, what they may do, the groups they belong to, who an item is
// shared with, and what the home page features. Modelled on the usual web GIS organization, roles, groups and sharing,
// kept small and provider-neutral: a backend implements PortalAdapter, and every portal component reads it.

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
  setSharing(itemId: string, sharing: Pick<ItemSharing, "access" | "groups">): Promise<ItemSharing>;
  /** Ids of the items the current user owns. */
  myItems(): Promise<string[]>;

  getFeatured(): Promise<FeaturedContent>;
  setFeatured(featured: FeaturedContent): Promise<FeaturedContent>;

  /**
   * Save a dataset's details to the catalog (its collection's title, `regolith:summary`, description, `regolith:terms`,
   * `regolith:acknowledgements`, keywords and licence). Allowed to its owner with "content:edit-own" and to anyone with
   * "content:edit-any". Optional: without it, item pages offer no Edit for datasets. Web maps save through WebMapAdapter.
   */
  updateItemDetails?(itemId: string, details: ItemDetailsEdit): Promise<void>;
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

/** An error with a message fit to show, and the HTTP-like status that caused it. */
export class PortalError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
  ) {
    super(message);
    this.name = "PortalError";
  }
}
