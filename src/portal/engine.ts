// The portal's rules as plain data in, plain data out: who may see and change which users, groups, items and featured
// content (see docs/portal-api.md). A backend loads its stored PortalState, runs one call for the signed-in person,
// and saves toState() if the call succeeded. createMemoryPortal runs the same engine in the browser, so the rules
// a demo shows and the rules a server enforces are one piece of code.
//
// The engine never touches the state it was given: it works on a copy, and a call that throws leaves that copy
// as it was before the call.
import { BUILT_IN_ROLES, can, canEditItem, canManageGroup, privilegesOf, shareLevels } from "./privileges";
import { siteBrandFields } from "./brandCore";
import {
  PortalError,
  type Access,
  type ItemOwner,
  type ActivityEntry,
  type BannerContent,
  type ErrorPagesText,
  type FeaturedContent,
  type FooterLink,
  type GroupMember,
  type GroupRole,
  type HomeContent,
  type Invitation,
  type InviteOutcome,
  type ItemSharing,
  type MapDefaults,
  type OrganizationProfile,
  type OrganizationSettings,
  type PortalAdapter,
  type PortalGroup,
  type PortalRole,
  type PortalSelf,
  type Privilege,
  type ProfileEdit,
  type PortalUser,
} from "./types";
import { cleanBasemapSpecs } from "../catalog/basemaps";

/** The most invitations one inviteUsers call takes. Bigger lists go in several calls. */
export const MAX_BULK_INVITES = 100;
const MAX_NAME = 200;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Everything the portal stores, as JSON. A backend keeps it in one record; `version` is the format, not a revision. */
export interface PortalState {
  version: 1;
  users: PortalUser[];
  /** Groups without counts (counts depend on who asks). */
  groups: Omit<PortalGroup, "memberCount" | "itemCount">[];
  /** Members per group id. The owner is always in the list as "owner". */
  members: Record<string, { userId: string; role: GroupRole }[]>;
  /** Sharing per item id. An item with no entry is public and owned by nobody. */
  items: Record<string, ItemSharing>;
  featured: FeaturedContent;
  roles: PortalRole[];
  /** Organization rules (OrganizationSettings). Missing in states saved before v0.37. */
  settings?: OrganizationSettings;
  /** The activity log, oldest first, at most MAX_ACTIVITY entries. Missing in states saved before v0.37. */
  activity?: ActivityEntry[];
}

/** The most activity entries a state keeps; older ones drop off. */
export const MAX_ACTIVITY = 300;
/** Ids of the built-in roles, which can't be changed or deleted. */
const BUILT_IN_IDS = new Set(BUILT_IN_ROLES.map((r) => r.id));
/** Privileges a custom role may hold: the built-in ones. */
export const KNOWN_PRIVILEGES: Privilege[] = [...new Set(BUILT_IN_ROLES.flatMap((r) => r.privileges))];

export interface PortalEngineOptions {
  /** The signed-in person's user id, or null for nobody. A user who isn't active counts as nobody. */
  userId: string | null;
  /** The time to stamp new records with. Default: the current time. */
  now?: () => string;
  /** New ids for invited users and new groups. Default: crypto.randomUUID(). */
  newId?: (kind: "user" | "group") => string;
}

export interface NewItem {
  /** Default: the organization's defaultAccess, else "private". */
  access?: Access;
  groups?: string[];
  /** Its title, for the activity log. */
  title?: string;
}

export interface PortalEngine extends PortalAdapter {
  deleteAccount(): Promise<void>;
  inviteUsers(invitations: Invitation[]): Promise<InviteOutcome[]>;
  updateMe(patch: ProfileEdit): Promise<PortalSelf>;
  /** A copy of the state with every successful change so far. */
  toState(): PortalState;
  /** True once a call has changed the state. */
  changed(): boolean;
  /**
   * Record a new item owned by the signed-in person (needs content:create). Sharing goes through the same checks as
   * setSharing. Not part of PortalAdapter: adding data is the backend's own flow.
   */
  addItem(id: string, sharing?: NewItem): Promise<ItemSharing>;
  /** Forget an item's sharing (the owner or content:edit-any), and drop it from the featured list. */
  removeItem(id: string): Promise<void>;
  /** The organization's rules. Only administrators ("portal:configure"). */
  getSettings(): Promise<OrganizationSettings>;
  setSettings(settings: OrganizationSettings): Promise<OrganizationSettings>;
  saveRole(role: PortalRole): Promise<PortalRole>;
  deleteRole(id: string): Promise<void>;
  listActivity(options?: { since?: string }): Promise<ActivityEntry[]>;
  /**
   * Add something the backend did to the activity log, as the signed-in person (publishing, restoring or deleting a
   * dataset). Changes the state.
   */
  record(action: ActivityEntry["action"], target?: ActivityEntry["target"], detail?: string): void;
  /**
   * Whether the signed-in person (or nobody) may see an item: for a backend that serves items itself, such as saved
   * web maps. An item with no sharing record counts as public, so record every item you serve with addItem.
   */
  canSeeItem(id: string): boolean;
  /** Whether the signed-in person may change or delete an item (its owner with content:edit-own, or content:edit-any). */
  canEditItem(id: string): boolean;
  /**
   * Whether the signed-in person may change an item's details (updateItemDetails): what canEditItem allows, and for
   * someone with content:edit-any also a catalog item the portal has no record of.
   */
  canEditItemDetails(id: string): boolean;
}

/** The state of an organization with nobody in it yet. claimMembership adds the first administrator. */
export function emptyPortalState(roles: PortalRole[] = BUILT_IN_ROLES): PortalState {
  return { version: 1, users: [], groups: [], members: {}, items: {}, featured: { items: [], groups: [] }, roles: roles.map(copyRole) };
}

const copyRole = (r: PortalRole): PortalRole => ({ ...r, privileges: [...r.privileges] });

function copyState(s: PortalState): PortalState {
  if (!s || s.version !== 1) throw new PortalError("Unknown portal state format.", 500);
  return {
    version: 1,
    users: s.users.map((u) => ({ ...u })),
    groups: s.groups.map((g) => ({ ...g, tags: g.tags ? [...g.tags] : undefined })),
    members: Object.fromEntries(Object.entries(s.members).map(([k, list]) => [k, list.map((m) => ({ ...m }))])),
    items: Object.fromEntries(Object.entries(s.items).map(([k, it]) => [k, { ...it, groups: [...it.groups] }])),
    featured: copyFeatured(s.featured),
    roles: s.roles.map(copyRole),
    ...(s.settings ? { settings: { ...s.settings, ...(s.settings.joinDomains ? { joinDomains: [...s.settings.joinDomains] } : {}) } } : {}),
    ...(s.activity ? { activity: s.activity.map((a) => ({ ...a })) } : {}),
  };
}

/** The stored featured content and site settings, copied (without the read-only groupItems). */
function copyFeatured(f: FeaturedContent): FeaturedContent {
  return {
    items: [...f.items],
    groups: [...f.groups],
    ...(f.home ? { home: { ...f.home } } : {}),
    ...(f.site ? { site: { ...f.site } } : {}),
    ...(f.profile ? { profile: { ...f.profile } } : {}),
    ...(f.map
      ? {
          map: {
            ...f.map,
            ...(f.map.bbox ? { bbox: [...f.map.bbox] as MapDefaults["bbox"] } : {}),
            ...(f.map.basemaps ? { basemaps: f.map.basemaps.map((b) => ({ ...b })) } : {}),
          },
        }
      : {}),
    ...(f.footer ? { footer: f.footer.map((l) => ({ ...l })) } : {}),
    ...(f.banner ? { banner: copyBanner(f.banner) } : {}),
    ...(f.errors ? { errors: Object.fromEntries(Object.entries(f.errors).map(([k, v]) => [k, { ...v }])) } : {}),
  };
}

const copyBanner = (b: BannerContent): BannerContent => ({ ...b, ...(b.link ? { link: { ...b.link } } : {}) });

const defaultNow = () => new Date().toISOString();
const defaultId = () => globalThis.crypto.randomUUID();
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const adminsIn = (s: PortalState) => s.users.filter((u) => u.status === "active" && privilegesOf(u.role, s.roles).includes("members:manage"));

/** Run the portal's rules for one signed-in person over a stored state. */
export function createPortalEngine(state: PortalState, options: PortalEngineOptions): PortalEngine {
  let s = copyState(state);
  let dirty = false;
  const now = options.now ?? defaultNow;
  const newId = options.newId ?? defaultId;
  const userId = options.userId;

  /** Run a call on a scratch copy; keep it only if the call returns. */
  function run<T>(fn: () => T, mutates = false): Promise<T> {
    if (!mutates) {
      try {
        return Promise.resolve(fn());
      } catch (e) {
        return Promise.reject(e);
      }
    }
    const before = s;
    s = copyState(s);
    try {
      const value = fn();
      dirty = true;
      return Promise.resolve(value);
    } catch (e) {
      s = before;
      return Promise.reject(e);
    }
  }

  function self(): PortalSelf | null {
    const u = s.users.find((x) => x.id === userId);
    if (!u || u.status !== "active") return null;
    const groups = Object.keys(s.members).filter((id) => s.members[id]!.some((m) => m.userId === u.id));
    return { ...u, privileges: privilegesOf(u.role, s.roles), groups };
  }
  function need(): PortalSelf {
    const me = self();
    if (!me) throw new PortalError("Sign in first.", 401);
    return me;
  }
  function needPrivilege(me: PortalSelf, p: string, what: string): void {
    if (!can(me, p)) throw new PortalError(`Your role doesn't allow you to ${what}.`, 403);
  }
  const membersOf = (id: string) => (has(s.members, id) ? s.members[id]! : []);
  const isMember = (me: PortalSelf | null, id: string) => !!me && membersOf(id).some((m) => m.userId === me.id);
  const itemOf = (id: string) => (has(s.items, id) ? s.items[id] : undefined);

  function groupVisible(me: PortalSelf | null, g: PortalGroup): boolean {
    if (g.access === "public") return true;
    if (!me) return false;
    return g.access === "org" || isMember(me, g.id) || can(me, "groups:manage-any");
  }
  /** A member as an item's owner: their id, public name and picture only. */
  function ownerInfo(userId: string): ItemOwner {
    const u = s.users.find((x) => x.id === userId);
    return u ? { id: u.id, ...(u.name ? { name: u.name } : {}), ...(u.imageUrl ? { imageUrl: u.imageUrl } : {}) } : { id: userId };
  }

  function itemVisible(me: PortalSelf | null, id: string): boolean {
    const it = itemOf(id);
    if (!it || it.access === "public") return true;
    if (!me) return false;
    return it.access === "org" || it.owner === me.id || can(me, "content:edit-any") || it.groups.some((g) => isMember(me, g));
  }
  function findGroup(me: PortalSelf | null, id: string): PortalGroup {
    const g = s.groups.find((x) => x.id === id);
    // Missing and hidden look the same, so a name can't be probed.
    if (!g || !groupVisible(me, g)) throw new PortalError("That group doesn't exist or isn't shared with you.", 404);
    return g;
  }
  function withCounts(me: PortalSelf | null, g: PortalGroup): PortalGroup {
    const itemCount = Object.entries(s.items).filter(([id, it]) => it.groups.includes(g.id) && itemVisible(me, id)).length;
    return { ...g, tags: g.tags ? [...g.tags] : undefined, memberCount: membersOf(g.id).length, itemCount };
  }
  function memberList(id: string): GroupMember[] {
    return membersOf(id).flatMap((m) => {
      const u = s.users.find((x) => x.id === m.userId);
      return u ? [{ user: { id: u.id, name: u.name, email: u.email, imageUrl: u.imageUrl }, role: m.role }] : [];
    });
  }
  function needManage(me: PortalSelf, g: PortalGroup): void {
    if (!canManageGroup(me, g, memberList(g.id))) throw new PortalError("Only the group's owner and managers can change it.", 403);
  }
  function visibleSharing(me: PortalSelf | null, it: ItemSharing): ItemSharing {
    return { ...it, groups: it.groups.filter((gid) => s.groups.some((g) => g.id === gid && groupVisible(me, g))) };
  }
  /** Check new sharing against the person's role and groups; returns the groups to store. */
  function checkSharing(me: PortalSelf, current: string[], next: { access: Access; groups: string[] }): string[] {
    if (!shareLevels(me).includes(next.access)) throw new PortalError("Your role doesn't allow sharing that widely.", 403);
    const hidden = current.filter((gid) => !s.groups.some((g) => g.id === gid && groupVisible(me, g)));
    const added = next.groups.filter((gid) => !current.includes(gid));
    if (added.length && !can(me, "share:groups")) throw new PortalError("Your role doesn't allow sharing with groups.", 403);
    for (const gid of added) {
      findGroup(me, gid);
      if (!isMember(me, gid) && !can(me, "groups:manage-any")) throw new PortalError("You can only share with groups you belong to.", 403);
    }
    // Groups this person can't see stay as they were: saving never removes a share they couldn't know about.
    return [...new Set([...next.groups, ...hidden])];
  }
  const admins = () => adminsIn(s);

  /**
   * Nobody gives a role more than they hold: someone who may manage members but not, say, configure the portal can't
   * make anyone (themselves included) an administrator, nor change or remove a member whose role holds more than theirs.
   */
  function needRoleWithin(me: PortalSelf, roleId: string, what: string): void {
    if (privilegesOf(roleId, s.roles).some((p) => !me.privileges.includes(p))) throw new PortalError(`Your role doesn't allow you to ${what}.`, 403);
  }

  /** Adds one invited member, or throws a PortalError saying what is wrong with the invitation. */
  function addInvitation(me: PortalSelf, inv: Invitation): PortalUser {
    const email = typeof inv?.email === "string" ? inv.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(email) || email.length > 254) throw new PortalError("Enter an email address like name@example.org.");
    if (s.users.some((u) => u.email?.toLowerCase() === email)) throw new PortalError(`${email} is already a member or invited.`, 409);
    const role = inv.role || s.settings?.defaultRole || "viewer";
    if (!s.roles.some((r) => r.id === role)) throw new PortalError("Choose one of the organization's roles.");
    needRoleWithin(me, role, "invite someone with that role");
    const name = typeof inv.name === "string" ? inv.name.trim().replace(/\s+/g, " ") : "";
    if (name.length > MAX_NAME) throw new PortalError(`Keep the name under ${MAX_NAME} characters.`);
    const u: PortalUser = { id: newId("user"), email, name: name || undefined, role, status: "invited", created: now() };
    s.users.push(u);
    log("member.invite", { id: u.id, name: u.name || email, kind: "user" }, roleTitle(role));
    return { ...u };
  }

  const roleTitle = (id: string) => s.roles.find((r) => r.id === id)?.title ?? id;
  const userName = (id: string) => {
    const u = s.users.find((x) => x.id === id);
    return u?.name || u?.email || undefined;
  };
  /** Adds an entry to the activity log, as the signed-in person. */
  function log(action: ActivityEntry["action"], target?: ActivityEntry["target"], detail?: string): void {
    const me = s.users.find((x) => x.id === userId);
    const entry: ActivityEntry = {
      at: now(),
      action,
      ...(me ? { actor: { id: me.id, name: me.name || me.email } } : {}),
      ...(target ? { target: Object.fromEntries(Object.entries(target).filter(([, v]) => v !== undefined)) as ActivityEntry["target"] } : {}),
      ...(detail ? { detail: detail.slice(0, 200) } : {}),
    };
    s.activity = [...(s.activity ?? []), entry].slice(-MAX_ACTIVITY);
  }

  return {
    toState: () => copyState(s),
    changed: () => dirty,
    me: () => run(self),
    roles: () => run(() => s.roles.map(copyRole)),

    listUsers: (q = {}) =>
      run(() => {
        const me = need();
        needPrivilege(me, "members:view", "see the organization's members");
        const text = q.query?.trim().toLowerCase();
        const manage = can(me, "members:manage");
        return s.users
          .filter((u) => (manage || u.status === "active") && (!q.role || u.role === q.role) && (!q.status || u.status === q.status))
          .filter((u) => !text || `${u.name ?? ""} ${u.email ?? ""}`.toLowerCase().includes(text))
          .map((u) => (manage ? { ...u } : { ...u, email: undefined, lastSeen: undefined }));
      }),
    inviteUser: (inv) =>
      run(() => {
        const me = need();
        needPrivilege(me, "members:manage", "invite members");
        return addInvitation(me, inv);
      }, true),
    inviteUsers: (list) =>
      run(() => {
        const me = need();
        needPrivilege(me, "members:manage", "invite members");
        if (!Array.isArray(list)) throw new PortalError("Send a list of invitations.");
        if (list.length > MAX_BULK_INVITES) throw new PortalError(`Invite at most ${MAX_BULK_INVITES} people at a time.`, 413);
        // Each row stands alone: a bad row is reported and skipped, the others are saved.
        return list.map((inv): InviteOutcome => {
          const email = typeof inv?.email === "string" ? inv.email.trim().toLowerCase() : "";
          try {
            return { email, ok: true, user: addInvitation(me, inv) };
          } catch (e) {
            if (!(e instanceof PortalError)) throw e;
            return { email, ok: false, message: e.message, status: e.status };
          }
        });
      }, true),
    updateUser: (id, patch) =>
      run(() => {
        const me = need();
        needPrivilege(me, "members:manage", "change members");
        const u = s.users.find((x) => x.id === id);
        if (!u) throw new PortalError("That member doesn't exist.", 404);
        if (patch.role !== undefined && !s.roles.some((r) => r.id === patch.role)) throw new PortalError("Choose one of the organization's roles.");
        if (patch.status !== undefined && patch.status !== "active" && patch.status !== "disabled") throw new PortalError("Choose active or disabled.");
        needRoleWithin(me, u.role, "change a member whose role holds more than yours");
        if (patch.role !== undefined) needRoleWithin(me, patch.role, "give that role");
        // Only role and status change here; anything else in the patch is ignored.
        const clean = { ...(patch.role !== undefined && { role: patch.role }), ...(patch.status !== undefined && { status: patch.status }) };
        const next = { ...u, ...clean };
        const wasAdmin = admins().some((a) => a.id === id);
        const staysAdmin = next.status === "active" && privilegesOf(next.role, s.roles).includes("members:manage");
        if (wasAdmin && !staysAdmin && admins().length === 1) throw new PortalError("The organization needs at least one administrator.", 409);
        const before = { ...u };
        Object.assign(u, clean);
        const target = { id: u.id, name: u.name || u.email, kind: "user" as const };
        if (clean.role && clean.role !== before.role) log("member.role", target, roleTitle(clean.role));
        if (clean.status && clean.status !== before.status) log(clean.status === "disabled" ? "member.disable" : "member.enable", target);
        return { ...u };
      }, true),
    removeUser: (id) =>
      run(() => {
        const me = need();
        needPrivilege(me, "members:manage", "remove members");
        const target = s.users.find((u) => u.id === id);
        if (target) needRoleWithin(me, target.role, "remove a member whose role holds more than yours");
        if (admins().length === 1 && admins()[0]!.id === id) throw new PortalError("The organization needs at least one administrator.", 409);
        if (s.groups.some((g) => g.owner === id)) throw new PortalError("They own groups. Give those groups to someone else first.", 409);
        if (Object.values(s.items).some((it) => it.owner === id)) throw new PortalError("They own items. Give those items to someone else first.", 409);
        if (s.users.some((u) => u.id === id)) log("member.remove", { id, name: userName(id), kind: "user" });
        s.users = s.users.filter((u) => u.id !== id);
        for (const gid of Object.keys(s.members)) s.members[gid] = s.members[gid]!.filter((m) => m.userId !== id);
      }, true),

    updateMe: (patch) =>
      run(() => {
        const me = need();
        const u = s.users.find((x) => x.id === me.id)!;
        if (patch.name !== undefined) {
          const name = typeof patch.name === "string" ? patch.name.trim().slice(0, 80) : "";
          if (!name) throw new PortalError("Give your name.");
          u.name = name;
        }
        if (patch.imageUrl !== undefined) {
          const url = typeof patch.imageUrl === "string" ? patch.imageUrl.trim() : "";
          if (!url) delete u.imageUrl;
          else if (/^https:\/\/[^\s]+$/i.test(url) && url.length <= 2000) u.imageUrl = url;
          else throw new PortalError("A picture needs an https:// address.");
        }
        return self()!;
      }, true),

    deleteAccount: () =>
      run(() => {
        const me = need();
        if (admins().length === 1 && admins()[0]!.id === me.id)
          throw new PortalError("You are the only administrator. Make someone else an administrator first.", 409);
        const groups = s.groups.filter((g) => g.owner === me.id).length;
        const items = Object.values(s.items).filter((it) => it.owner === me.id).length;
        if (groups || items) {
          const what = [items ? `${items} ${items === 1 ? "item" : "items"}` : "", groups ? `${groups} ${groups === 1 ? "group" : "groups"}` : ""]
            .filter(Boolean)
            .join(" and ");
          throw new PortalError(`You own ${what}. Give them to someone else or delete them first.`, 409);
        }
        log("account.delete", { id: me.id, name: me.name || me.email, kind: "user" });
        s.users = s.users.filter((u) => u.id !== me.id);
        for (const gid of Object.keys(s.members)) s.members[gid] = s.members[gid]!.filter((m) => m.userId !== me.id);
      }, true),

    listGroups: (q = {}) =>
      run(() => {
        const me = self();
        const text = q.query?.trim().toLowerCase();
        return s.groups
          .filter((g) => groupVisible(me, g) && (!q.member || isMember(me, g.id)))
          .filter((g) => !text || `${g.title} ${g.summary ?? ""} ${(g.tags ?? []).join(" ")}`.toLowerCase().includes(text))
          .map((g) => withCounts(me, g));
      }),
    getGroup: (id) =>
      run(() => {
        const me = self();
        const g = s.groups.find((x) => x.id === id);
        return g && groupVisible(me, g) ? withCounts(me, g) : null;
      }),
    createGroup: (input) =>
      run(() => {
        const me = need();
        needPrivilege(me, "groups:create", "create groups");
        const title = input.title.trim();
        if (!title) throw new PortalError("Give the group a name.");
        if (s.groups.some((g) => g.title.toLowerCase() === title.toLowerCase() && g.owner === me.id))
          throw new PortalError("You already own a group with that name.", 409);
        const g: PortalGroup = { ...groupFields(input), title, id: newId("group"), owner: me.id, created: now() };
        s.groups.push(g);
        s.members[g.id] = [{ userId: me.id, role: "owner" }];
        log("group.create", { id: g.id, name: g.title, kind: "group" });
        return withCounts(me, g);
      }, true),
    updateGroup: (id, patch) =>
      run(() => {
        const me = need();
        const g = findGroup(me, id);
        needManage(me, g);
        if (patch.title !== undefined && !patch.title.trim()) throw new PortalError("Give the group a name.");
        Object.assign(g, groupFields(patch), patch.title ? { title: patch.title.trim() } : {});
        return withCounts(me, g);
      }, true),
    deleteGroup: (id) =>
      run(() => {
        const me = need();
        const g = findGroup(me, id);
        if (g.owner !== me.id && !can(me, "groups:manage-any")) throw new PortalError("Only the group's owner can delete it.", 403);
        log("group.delete", { id, name: g.title, kind: "group" });
        s.groups = s.groups.filter((x) => x.id !== id);
        delete s.members[id];
        for (const it of Object.values(s.items)) it.groups = it.groups.filter((x) => x !== id);
        s.featured.groups = s.featured.groups.filter((x) => x !== id);
      }, true),
    groupMembers: (id) =>
      run(() => {
        findGroup(self(), id);
        return memberList(id);
      }),
    addGroupMembers: (id, userIds) =>
      run(() => {
        const me = need();
        const g = findGroup(me, id);
        needManage(me, g);
        const list = membersOf(id);
        for (const uid of userIds) {
          const u = s.users.find((x) => x.id === uid && x.status !== "disabled");
          if (!u) throw new PortalError("Only members of the organization can join a group.", 404);
          if (!list.some((m) => m.userId === uid)) list.push({ userId: uid, role: "member" });
        }
        s.members[id] = list;
        return memberList(id);
      }, true),
    setGroupMemberRole: (id, userId, role) =>
      run(() => {
        const me = need();
        const g = findGroup(me, id);
        needManage(me, g);
        if (role !== "manager" && role !== "member") throw new PortalError("Choose manager or member.");
        const m = membersOf(id).find((x) => x.userId === userId);
        if (!m) throw new PortalError("They aren't in this group.", 404);
        if (m.role === "owner") throw new PortalError("The owner's role can't change.", 409);
        m.role = role;
        return memberList(id);
      }, true),
    removeGroupMember: (id, userId) =>
      run(() => {
        const me = need();
        const g = findGroup(me, id);
        if (userId !== me.id) needManage(me, g);
        if (g.owner === userId) throw new PortalError("The owner can't leave or be removed. Delete the group instead.", 409);
        s.members[id] = membersOf(id).filter((m) => m.userId !== userId);
        return memberList(id);
      }, true),
    joinGroup: (id) =>
      run(() => {
        const me = need();
        const g = findGroup(me, id);
        needPrivilege(me, "groups:join", "join groups");
        if (g.join !== "open") throw new PortalError("This group is by invitation. Ask its owner to add you.", 403);
        if (!isMember(me, id)) s.members[id] = [...membersOf(id), { userId: me.id, role: "member" }];
      }, true),
    leaveGroup: (id) =>
      run(() => {
        const me = need();
        const g = findGroup(me, id);
        if (g.owner === me.id) throw new PortalError("The owner can't leave or be removed. Delete the group instead.", 409);
        s.members[id] = membersOf(id).filter((m) => m.userId !== me.id);
      }, true),
    groupItems: (id) =>
      run(() => {
        const me = self();
        findGroup(me, id);
        return Object.entries(s.items)
          .filter(([iid, it]) => it.groups.includes(id) && itemVisible(me, iid))
          .map(([iid]) => iid);
      }),

    getSharing: (itemId) =>
      run(() => {
        const me = self();
        const it = itemOf(itemId);
        return it && canEditItem(me, it) ? visibleSharing(me, it) : null;
      }),
    setSharing: (itemId, next) =>
      run(() => {
        const me = need();
        const it = itemOf(itemId);
        if (!it || !itemVisible(me, itemId)) throw new PortalError("That item doesn't exist or isn't shared with you.", 404);
        if (!canEditItem(me, it)) throw new PortalError("Only the item's owner or an administrator can change its sharing.", 403);
        const before = it.access;
        it.groups = checkSharing(me, it.groups, next);
        it.access = next.access;
        if (before !== next.access) log("item.share", { id: itemId, kind: "item" }, next.access);
        // A featured item must stay public, so narrowing its sharing takes it off the home page.
        if (it.access !== "public") s.featured.items = s.featured.items.filter((x) => x !== itemId);
        return visibleSharing(me, it);
      }, true),
    getItemOwner: (itemId) =>
      run(() => {
        const me = self();
        const it = itemOf(itemId);
        if (!it || !itemVisible(me, itemId)) return null;
        return ownerInfo(it.owner);
      }),
    listItemOwners: () =>
      run(() => {
        const me = self();
        const out: Record<string, ItemOwner> = {};
        for (const [id, it] of Object.entries(s.items)) if (itemVisible(me, id)) out[id] = ownerInfo(it.owner);
        return out;
      }),
    setItemOwner: (itemId, userId) =>
      run(() => {
        const me = need();
        needPrivilege(me, "content:edit-any", "change who owns an item");
        const to = s.users.find((x) => x.id === userId);
        if (!to || to.status !== "active") throw new PortalError("Choose an active member.", 400);
        const it = itemOf(itemId) ?? (s.items[itemId] = { owner: to.id, access: "public", groups: [] });
        it.owner = to.id;
        log("item.owner", { id: itemId, kind: "item" }, to.name ?? to.email);
        return visibleSharing(me, it);
      }, true),
    myItems: () =>
      run(() => {
        const me = need();
        return Object.entries(s.items)
          .filter(([, it]) => it.owner === me.id)
          .map(([id]) => id);
      }),

    addItem: (id, sharing = {}) =>
      run(() => {
        const me = need();
        needPrivilege(me, "content:create", "add items");
        if (!id) throw new PortalError("An item needs an id.");
        if (itemOf(id)) throw new PortalError("An item with that id already exists.", 409);
        // Without a level of its own, a new item starts at the organization's default, as wide as the person may share.
        const wanted = sharing.access ?? s.settings?.defaultAccess ?? "private";
        const access = sharing.access ?? (shareLevels(me).includes(wanted) ? wanted : "private");
        const it: ItemSharing = { owner: me.id, access, groups: checkSharing(me, [], { access, groups: sharing.groups ?? [] }) };
        s.items[id] = it;
        log("item.add", { id, name: sharing.title, kind: "item" });
        return visibleSharing(me, it);
      }, true),
    removeItem: (id) =>
      run(() => {
        const me = need();
        const it = itemOf(id);
        if (!it || !itemVisible(me, id)) throw new PortalError("That item doesn't exist or isn't shared with you.", 404);
        if (!canEditItem(me, it)) throw new PortalError("Only the item's owner or an administrator can remove it.", 403);
        delete s.items[id];
        s.featured.items = s.featured.items.filter((x) => x !== id);
        log("item.delete", { id, kind: "item" });
      }, true),

    canSeeItem: (id) => itemVisible(self(), id),
    canEditItem: (id) => {
      const it = itemOf(id);
      return !!it && canEditItem(self(), it);
    },
    canEditItemDetails: (id) => {
      const me = self();
      const it = itemOf(id);
      return can(me, "content:edit-any") || (!!it && canEditItem(me, it));
    },

    getFeatured: () =>
      run(() => {
        const me = self();
        const shownGroups = s.featured.groups.filter((id) => s.groups.some((g) => g.id === id && groupVisible(me, g)));
        return {
          items: s.featured.items.filter((id) => itemVisible(me, id)),
          groups: shownGroups,
          ...(shownGroups.length
            ? {
                groupItems: Object.fromEntries(
                  shownGroups.map((gid) => [
                    gid,
                    Object.entries(s.items)
                      .filter(([iid, it]) => it.groups.includes(gid) && itemVisible(me, iid))
                      .map(([iid]) => iid),
                  ]),
                ),
              }
            : {}),
          ...(s.featured.home ? { home: { ...s.featured.home } } : {}),
          ...(s.featured.site ? { site: { ...s.featured.site } } : {}),
          ...(s.featured.profile ? { profile: { ...s.featured.profile } } : {}),
          ...(s.featured.map ? { map: copyFeatured(s.featured).map } : {}),
          ...(s.featured.footer ? { footer: s.featured.footer.map((l) => ({ ...l })) } : {}),
          // A banner that is off is an administrator's draft: nobody else gets it.
          ...(s.featured.banner && (s.featured.banner.enabled || can(me, "portal:configure")) ? { banner: copyBanner(s.featured.banner) } : {}),
          ...(s.featured.errors ? { errors: copyFeatured(s.featured).errors } : {}),
        };
      }),
    setFeatured: (f) =>
      run(() => {
        const me = need();
        needPrivilege(me, "portal:configure", "change the home page");
        for (const id of f.items) if ((itemOf(id)?.access ?? "public") !== "public") throw new PortalError("Only items shared with everyone can be featured.");
        for (const id of f.groups) if (findGroup(me, id).access !== "public") throw new PortalError("Only groups everyone can see can be featured.");
        const home = f.home === undefined ? s.featured.home : homeFields(f.home);
        const brand = f.site === undefined ? s.featured.site : siteBrandFields(f.site);
        const site = brand && Object.keys(brand).length ? brand : undefined;
        const prof = f.profile === undefined ? s.featured.profile : profileFields(f.profile);
        const profile = prof && Object.keys(prof).length ? prof : undefined;
        const mapDefs = f.map === undefined ? s.featured.map : mapFields(f.map, s.roles);
        const map = mapDefs && Object.keys(mapDefs).length ? mapDefs : undefined;
        const links = f.footer === undefined ? s.featured.footer : footerFields(f.footer);
        const footer = links?.length ? links : undefined;
        const banner = f.banner === undefined ? s.featured.banner : bannerFields(f.banner);
        const errors = f.errors === undefined ? s.featured.errors : errorPagesFields(f.errors);
        const before = JSON.stringify(copyFeatured(s.featured));
        s.featured = {
          items: [...new Set(f.items)],
          groups: [...new Set(f.groups)],
          ...(home ? { home } : {}),
          ...(site ? { site } : {}),
          ...(profile ? { profile } : {}),
          ...(map ? { map } : {}),
          ...(footer ? { footer } : {}),
          ...(banner ? { banner } : {}),
          ...(errors ? { errors } : {}),
        };
        if (JSON.stringify(s.featured) !== before) log("site.change", { id: "site", kind: "site" });
        return copyFeatured(s.featured);
      }, true),

    getSettings: () =>
      run(() => {
        needPrivilege(need(), "portal:configure", "see the organization's settings");
        return settingsOf(s);
      }),
    setSettings: (input) =>
      run(() => {
        needPrivilege(need(), "portal:configure", "change the organization's settings");
        const next = settingsFields(input ?? {});
        if (next.defaultRole && !s.roles.some((r) => r.id === next.defaultRole)) throw new PortalError("Choose one of the organization's roles.");
        if (next.defaultRole && privilegesOf(next.defaultRole, s.roles).includes("members:manage") && next.joinDomains?.length)
          throw new PortalError("People who join by email domain can't start as administrators. Choose another role.");
        s.settings = next;
        log("settings.change", { id: "settings", kind: "site" });
        return settingsOf(s);
      }, true),

    saveRole: (input) =>
      run(() => {
        needPrivilege(need(), "portal:configure", "change roles");
        const title = typeof input?.title === "string" ? input.title.trim().replace(/\s+/g, " ").slice(0, 60) : "";
        if (!title) throw new PortalError("Give the role a name.");
        const privileges = [...new Set((Array.isArray(input.privileges) ? input.privileges : []).filter((p) => KNOWN_PRIVILEGES.includes(p)))];
        const description = typeof input.description === "string" && input.description.trim() ? input.description.trim().slice(0, 200) : undefined;
        const existing = input.id ? s.roles.find((r) => r.id === input.id) : undefined;
        if (input.id && !existing) throw new PortalError("That role doesn't exist.", 404);
        if (existing && BUILT_IN_IDS.has(existing.id)) throw new PortalError("Built-in roles can't change. Make a new role instead.", 409);
        if (s.roles.some((r) => r.id !== existing?.id && r.title.toLowerCase() === title.toLowerCase()))
          throw new PortalError("There is already a role with that name.", 409);
        if (existing) {
          const holders = s.users.filter((u) => u.role === existing.id && u.status === "active");
          const losesAdmin = existing.privileges.includes("members:manage") && !privileges.includes("members:manage");
          if (losesAdmin && holders.length && admins().every((a) => a.role === existing.id))
            throw new PortalError("The organization needs at least one administrator.", 409);
          Object.assign(existing, { title, privileges, description });
          if (!description) delete existing.description;
          log("role.save", { id: existing.id, name: title, kind: "role" });
          return copyRole(existing);
        }
        const base =
          title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 40) || "role";
        let id = base;
        for (let n = 2; s.roles.some((r) => r.id === id); n++) id = `${base}-${n}`;
        const role: PortalRole = { id, title, privileges, ...(description ? { description } : {}) };
        s.roles.push(role);
        log("role.save", { id, name: title, kind: "role" });
        return copyRole(role);
      }, true),
    deleteRole: (id) =>
      run(() => {
        needPrivilege(need(), "portal:configure", "change roles");
        const role = s.roles.find((r) => r.id === id);
        if (!role) throw new PortalError("That role doesn't exist.", 404);
        if (BUILT_IN_IDS.has(id)) throw new PortalError("Built-in roles can't be deleted.", 409);
        const holders = s.users.filter((u) => u.role === id).length;
        if (holders) throw new PortalError(`${holders} ${holders === 1 ? "member has" : "members have"} this role. Give them another role first.`, 409);
        if (s.settings?.defaultRole === id) throw new PortalError("New members get this role. Choose another default first.", 409);
        s.roles = s.roles.filter((r) => r.id !== id);
        log("role.delete", { id, name: role.title, kind: "role" });
      }, true),

    listActivity: (options = {}) =>
      run(() => {
        needPrivilege(need(), "portal:configure", "see the organization's activity");
        const from = options.since ? Date.parse(options.since) : NaN;
        return (s.activity ?? [])
          .filter((a) => Number.isNaN(from) || Date.parse(a.at) >= from)
          .map((a) => ({ ...a }))
          .reverse();
      }),
    record: (action, target, detail) => {
      log(action, target, detail);
      dirty = true;
    },
  };
}

/** The stored settings, copied, with nothing left undefined. */
function settingsOf(s: PortalState): OrganizationSettings {
  const out = s.settings ?? {};
  return { ...out, ...(out.joinDomains ? { joinDomains: [...out.joinDomains] } : {}) };
}

const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Only the settings fields, checked: domains lower case and valid, a known access level, a licence id. */
export function settingsFields(input: OrganizationSettings): OrganizationSettings {
  const out: OrganizationSettings = {};
  if (Array.isArray(input.joinDomains)) {
    const domains = [...new Set(input.joinDomains.map((d) => (typeof d === "string" ? d.trim().toLowerCase().replace(/^@/, "") : "")).filter(Boolean))];
    const bad = domains.find((d) => !DOMAIN_RE.test(d));
    if (bad) throw new PortalError(`"${bad}" isn't an email domain like example.gov.`);
    if (domains.length > 20) throw new PortalError("List at most 20 domains.");
    if (domains.length) out.joinDomains = domains;
  }
  if (typeof input.defaultRole === "string" && input.defaultRole) out.defaultRole = input.defaultRole;
  if (input.defaultAccess === "private" || input.defaultAccess === "org" || input.defaultAccess === "public") out.defaultAccess = input.defaultAccess;
  if (typeof input.defaultLicense === "string" && input.defaultLicense.trim()) {
    const lic = input.defaultLicense.trim();
    if (!/^[A-Za-z0-9.+-]{1,64}$/.test(lic)) throw new PortalError("Use a licence id such as CC-BY-4.0.");
    out.defaultLicense = lic;
  }
  if (Array.isArray(input.acceptedFindings)) {
    const rules = [...new Set(input.acceptedFindings.filter((r): r is string => typeof r === "string" && /^[A-Za-z0-9-]{1,32}$/.test(r)))];
    if (rules.length > 100) throw new PortalError("Accept at most 100 kinds of finding.");
    if (rules.length) out.acceptedFindings = rules;
  }
  return out;
}

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** The organization's profile, checked: an email address, an https website. */
export function profileFields(input: OrganizationProfile): OrganizationProfile {
  const email = text(input.email, 254)?.toLowerCase();
  if (email && !EMAIL_RE.test(email)) throw new PortalError("Enter an email address like data@example.gov.");
  const url = text(input.url, 2000);
  if (url && !/^https:\/\/[^\s]+$/i.test(url)) throw new PortalError("A website needs an https:// address.");
  return clean({ name: text(input.name, 200), email, url, credit: text(input.credit, 500) });
}

/** Map defaults, checked: a sane west-south-east-north box, a known unit system. */
export function mapFields(input: MapDefaults, _roles?: unknown): MapDefaults {
  void _roles;
  const out: MapDefaults = {};
  const basemap = text(input.basemap, 100);
  if (basemap) out.basemap = basemap;
  if (input.basemaps !== undefined) {
    if (!Array.isArray(input.basemaps) || input.basemaps.length > 20) throw new PortalError("Keep it to 20 basemaps.");
    const clean = cleanBasemapSpecs(input.basemaps);
    if (clean.length !== input.basemaps.length) throw new PortalError("Each basemap needs a name and an https:// address or a path on this site.");
    out.basemaps = clean;
  }
  if (typeof input.allowOnlineBasemaps === "boolean") out.allowOnlineBasemaps = input.allowOnlineBasemaps;
  if (input.units === "metric" || input.units === "imperial") out.units = input.units;
  const b = input.bbox;
  if (Array.isArray(b)) {
    const [w, so, e, n] = b.map(Number) as [number, number, number, number];
    const ok = b.length === 4 && [w, so, e, n].every(Number.isFinite) && w >= -180 && e <= 180 && so >= -90 && n <= 90 && so < n && w !== e;
    if (!ok) throw new PortalError("The starting area isn't a valid box.");
    out.bbox = [w, so, e, n];
  }
  return out;
}

const LINK_RE = /^(https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|\/(?!\/)[^\s]*)$/i;

/** Footer links, checked: at most six, each with a label and an https, mailto: or site address. */
export function footerFields(input: FooterLink[]): FooterLink[] {
  if (!Array.isArray(input)) return [];
  const out = input.map((l) => ({ label: text(l?.label, 40) ?? "", href: text(l?.href, 2000) ?? "" })).filter((l) => l.label || l.href);
  if (out.length > 6) throw new PortalError("Keep the footer to six links.");
  for (const l of out) {
    if (!l.label) throw new PortalError("Give every footer link a label.");
    if (!LINK_RE.test(l.href)) throw new PortalError(`"${l.label}" needs an https:// or mailto: address, or a path such as /terms.`);
  }
  return out;
}

/** The error page kinds an administrator may reword. */
export const ERROR_PAGE_KINDS = ["notFound", "signIn", "noAccess", "error"] as const;

/**
 * An administrator's words for the error pages, checked: known kinds only, plain text, a title of at most 80 characters
 * and a message of at most 280. Undefined when nothing is left.
 */
export function errorPagesFields(input: ErrorPagesText | null): ErrorPagesText | undefined {
  if (!input || typeof input !== "object") return undefined;
  const out: ErrorPagesText = {};
  for (const kind of ERROR_PAGE_KINDS) {
    const v = input[kind];
    if (!v || typeof v !== "object") continue;
    const flat = (x: unknown) => (typeof x === "string" ? x.replace(/\s+/g, " ") : x);
    const page = clean({ title: text(flat(v.title), 80), message: text(flat(v.message), BANNER_MAX) });
    if (Object.keys(page).length) out[kind] = page;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The longest banner message, in characters. */
export const BANNER_MAX = 280;

/**
 * A site banner, checked: plain text up to BANNER_MAX characters, a known tone, an https, mailto: or site link, and a
 * showing window whose end comes after its start. Undefined (no banner) when it has no words and is off.
 */
export function bannerFields(input: BannerContent | null): BannerContent | undefined {
  if (!input || typeof input !== "object") return undefined;
  const message = typeof input.message === "string" ? input.message.replace(/\s+/g, " ").trim() : "";
  const enabled = input.enabled === true;
  if (message.length > BANNER_MAX) throw new PortalError(`Keep the banner to ${BANNER_MAX} characters.`);
  if (!message) {
    if (enabled) throw new PortalError("Write the banner's message before turning it on.");
    return undefined;
  }
  const tone = input.tone === "warning" || input.tone === "critical" ? input.tone : "info";
  let link: FooterLink | undefined;
  const label = text(input.link?.label, 40);
  const href = text(input.link?.href, 2000);
  if (label || href) {
    if (!label) throw new PortalError("Give the banner's link a label.");
    if (!href || !LINK_RE.test(href)) throw new PortalError("The banner's link needs an https:// or mailto: address, or a path such as /status.");
    link = { label, href };
  }
  const when = (v: unknown, what: string) => {
    if (typeof v !== "string" || !v.trim()) return undefined;
    const t = Date.parse(v);
    if (!Number.isFinite(t)) throw new PortalError(`The banner's ${what} time isn't a date.`);
    return new Date(t).toISOString();
  };
  const starts = when(input.starts, "start");
  const ends = when(input.ends, "end");
  if (starts && ends && Date.parse(ends) <= Date.parse(starts)) throw new PortalError("The banner has to end after it starts.");
  return {
    enabled,
    message,
    tone,
    ...(link ? { link } : {}),
    ...(starts ? { starts } : {}),
    ...(ends ? { ends } : {}),
    dismissible: input.dismissible !== false,
  };
}

/** Only the home page fields the editor knows, as plain short strings; a picture only from https or this site. */
function homeFields(input: HomeContent): HomeContent {
  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const image = text(input.image, 2000);
  const out: HomeContent = {
    title: text(input.title, 120),
    tagline: text(input.tagline, 300),
    image: image && (/^https:\/\//i.test(image) || /^\.{0,2}\/(?!\/)/.test(image)) ? image : undefined,
    align: input.align === "center" ? "center" : input.align === "start" ? "start" : undefined,
    search: typeof input.search === "boolean" ? input.search : undefined,
    featured: typeof input.featured === "boolean" ? input.featured : undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as HomeContent;
}

/** Only the fields a caller may set on a group: never its id, owner or created time. */
function groupFields(input: Partial<Omit<PortalGroup, "id" | "owner" | "created" | "memberCount" | "itemCount">>) {
  const out: Partial<PortalGroup> = {};
  for (const k of ["title", "summary", "description", "thumbnailUrl", "access", "join", "tags"] as const)
    if (input[k] !== undefined) (out as Record<string, unknown>)[k] = input[k];
  return out as Omit<PortalGroup, "id" | "owner">;
}

/** Who signed in, as the identity provider proved it. Only `sub` and a verified email are trusted. */
export interface SignInClaims {
  /** The provider's stable subject id. It becomes the user id. */
  sub: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  imageUrl?: string;
  /** The deploy's first-administrator email. */
  adminEmail?: string;
  /**
   * When the person signed in (ISO time; OIDC `auth_time`, else the token's `iat`). Becomes the member's `lastSeen`.
   * It stays the same across token refreshes, so the state changes once per sign-in, not on every request.
   */
  signedInAt?: string;
}

export interface ClaimResult {
  state: PortalState;
  /** The member they signed in as, or null when they aren't one (not invited, or disabled). */
  user: PortalUser | null;
  /** True when state differs from the input and should be saved. */
  changed: boolean;
}

/**
 * Match a sign-in to a member, in this order:
 * 1. a member whose id is `sub` (null if disabled);
 * 2. an invited member with the same verified email, who becomes active with `sub` as their id (every reference to
 *    their old id moves with them);
 * 3. the verified `adminEmail` while the organization has no active administrator: a new administrator.
 * Anyone else gets null, and the caller treats them as signed out. Name and picture fill in only where missing.
 */
export function claimMembership(state: PortalState, claims: SignInClaims, options: { now?: () => string } = {}): ClaimResult {
  const now = options.now ?? defaultNow;
  const s = copyState(state);
  const sub = claims.sub?.trim();
  if (!sub) return { state: s, user: null, changed: false };
  const email = claims.emailVerified ? claims.email?.trim().toLowerCase() || undefined : undefined;
  const at = claims.signedInAt ? Date.parse(claims.signedInAt) : NaN;
  const signedInAt = Number.isFinite(at) ? new Date(at).toISOString() : undefined;
  const fill = (u: PortalUser): boolean => {
    const before = JSON.stringify(u);
    if (!u.name && claims.name?.trim()) u.name = claims.name.trim();
    if (!u.imageUrl && claims.imageUrl) u.imageUrl = claims.imageUrl;
    if (!u.email && email) u.email = email;
    if (signedInAt && (!u.lastSeen || u.lastSeen < signedInAt)) u.lastSeen = signedInAt;
    const changed = JSON.stringify(u) !== before;
    return changed;
  };

  const known = s.users.find((u) => u.id === sub);
  if (known) {
    if (known.status === "disabled") return { state: s, user: null, changed: false };
    let changed = fill(known);
    if (known.status === "invited") {
      known.status = "active";
      changed = true;
    }
    return { state: s, user: { ...known }, changed };
  }

  if (email) {
    const invited = s.users.find((u) => u.status === "invited" && u.email?.toLowerCase() === email);
    if (invited) {
      const old = invited.id;
      invited.id = sub;
      invited.status = "active";
      fill(invited);
      for (const list of Object.values(s.members)) for (const m of list) if (m.userId === old) m.userId = sub;
      for (const g of s.groups) if (g.owner === old) g.owner = sub;
      for (const it of Object.values(s.items)) if (it.owner === old) it.owner = sub;
      return { state: s, user: { ...invited }, changed: true };
    }
    const adminRole = s.roles.find((r) => r.id === "administrator") ?? s.roles.find((r) => r.privileges.includes("members:manage"));
    if (adminRole && claims.adminEmail && email === claims.adminEmail.trim().toLowerCase() && adminsIn(s).length === 0) {
      const u: PortalUser = { id: sub, email, role: adminRole.id, status: "active", created: now() };
      fill(u);
      s.users.push(u);
      return { state: s, user: { ...u }, changed: true };
    }
    // Someone from an allowed email domain joins with the default role.
    const domain = email.split("@")[1] ?? "";
    const role = s.settings?.defaultRole ?? "viewer";
    if (domain && s.settings?.joinDomains?.includes(domain) && s.roles.some((r) => r.id === role) && !privilegesOf(role, s.roles).includes("members:manage")) {
      const u: PortalUser = { id: sub, email, role, status: "active", created: now() };
      fill(u);
      s.users.push(u);
      const entry: ActivityEntry = {
        at: now(),
        action: "member.join",
        actor: { id: sub, name: u.name || email },
        target: { id: sub, name: u.name || email, kind: "user" },
      };
      s.activity = [...(s.activity ?? []), entry].slice(-MAX_ACTIVITY);
      return { state: s, user: { ...u }, changed: true };
    }
  }
  return { state: s, user: null, changed: false };
}
