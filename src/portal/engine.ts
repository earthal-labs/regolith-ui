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
  type FeaturedContent,
  type GroupMember,
  type GroupRole,
  type HomeContent,
  type Invitation,
  type InviteOutcome,
  type ItemSharing,
  type PortalAdapter,
  type PortalGroup,
  type PortalRole,
  type PortalSelf,
  type ProfileEdit,
  type PortalUser,
} from "./types";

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
}

export interface PortalEngineOptions {
  /** The signed-in person's user id, or null for nobody. A user who isn't active counts as nobody. */
  userId: string | null;
  /** The time to stamp new records with. Default: the current time. */
  now?: () => string;
  /** New ids for invited users and new groups. Default: crypto.randomUUID(). */
  newId?: (kind: "user" | "group") => string;
}

export interface NewItem {
  /** Default "private". */
  access?: Access;
  groups?: string[];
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
    featured: {
      items: [...s.featured.items],
      groups: [...s.featured.groups],
      ...(s.featured.home ? { home: { ...s.featured.home } } : {}),
      ...(s.featured.site ? { site: { ...s.featured.site } } : {}),
    },
    roles: s.roles.map(copyRole),
  };
}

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

  /** Adds one invited member, or throws a PortalError saying what is wrong with the invitation. */
  function addInvitation(inv: Invitation): PortalUser {
    const email = typeof inv?.email === "string" ? inv.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(email) || email.length > 254) throw new PortalError("Enter an email address like name@example.org.");
    if (s.users.some((u) => u.email?.toLowerCase() === email)) throw new PortalError(`${email} is already a member or invited.`, 409);
    if (!s.roles.some((r) => r.id === inv.role)) throw new PortalError("Choose one of the organization's roles.");
    const name = typeof inv.name === "string" ? inv.name.trim().replace(/\s+/g, " ") : "";
    if (name.length > MAX_NAME) throw new PortalError(`Keep the name under ${MAX_NAME} characters.`);
    const u: PortalUser = { id: newId("user"), email, name: name || undefined, role: inv.role, status: "invited", created: now() };
    s.users.push(u);
    return { ...u };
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
        needPrivilege(need(), "members:manage", "invite members");
        return addInvitation(inv);
      }, true),
    inviteUsers: (list) =>
      run(() => {
        needPrivilege(need(), "members:manage", "invite members");
        if (!Array.isArray(list)) throw new PortalError("Send a list of invitations.");
        if (list.length > MAX_BULK_INVITES) throw new PortalError(`Invite at most ${MAX_BULK_INVITES} people at a time.`, 413);
        // Each row stands alone: a bad row is reported and skipped, the others are saved.
        return list.map((inv): InviteOutcome => {
          const email = typeof inv?.email === "string" ? inv.email.trim().toLowerCase() : "";
          try {
            return { email, ok: true, user: addInvitation(inv) };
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
        // Only role and status change here; anything else in the patch is ignored.
        const clean = { ...(patch.role !== undefined && { role: patch.role }), ...(patch.status !== undefined && { status: patch.status }) };
        const next = { ...u, ...clean };
        const wasAdmin = admins().some((a) => a.id === id);
        const staysAdmin = next.status === "active" && privilegesOf(next.role, s.roles).includes("members:manage");
        if (wasAdmin && !staysAdmin && admins().length === 1) throw new PortalError("The organization needs at least one administrator.", 409);
        Object.assign(u, clean);
        return { ...u };
      }, true),
    removeUser: (id) =>
      run(() => {
        const me = need();
        needPrivilege(me, "members:manage", "remove members");
        if (admins().length === 1 && admins()[0]!.id === id) throw new PortalError("The organization needs at least one administrator.", 409);
        if (s.groups.some((g) => g.owner === id)) throw new PortalError("They own groups. Give those groups to someone else first.", 409);
        if (Object.values(s.items).some((it) => it.owner === id)) throw new PortalError("They own items. Give those items to someone else first.", 409);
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
        it.groups = checkSharing(me, it.groups, next);
        it.access = next.access;
        // A featured item must stay public, so narrowing its sharing takes it off the home page.
        if (it.access !== "public") s.featured.items = s.featured.items.filter((x) => x !== itemId);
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
        const access = sharing.access ?? "private";
        const it: ItemSharing = { owner: me.id, access, groups: checkSharing(me, [], { access, groups: sharing.groups ?? [] }) };
        s.items[id] = it;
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
        s.featured = { items: [...new Set(f.items)], groups: [...new Set(f.groups)], ...(home ? { home } : {}), ...(site ? { site } : {}) };
        return { items: [...s.featured.items], groups: [...s.featured.groups], ...(home ? { home: { ...home } } : {}), ...(site ? { site: { ...site } } : {}) };
      }, true),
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
  }
  return { state: s, user: null, changed: false };
}
