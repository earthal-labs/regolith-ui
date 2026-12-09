// An in-memory PortalAdapter for Storybook, tests and demos. It applies the same visibility and permission rules a
// real backend must (see docs/portal-api.md), so it doubles as their reference. Never use it to protect anything:
// everything lives in the browser.
import { BUILT_IN_ROLES, can, canEditItem, canManageGroup, privilegesOf, shareLevels } from "./privileges";
import {
  PortalError,
  type FeaturedContent,
  type GroupMember,
  type GroupRole,
  type ItemSharing,
  type PortalAdapter,
  type PortalGroup,
  type PortalRole,
  type PortalSelf,
  type PortalUser,
} from "./types";

export interface MemoryPortalSeed {
  users: PortalUser[];
  /** Groups, each with its members (the owner is added as "owner" if missing). */
  groups?: (Omit<PortalGroup, "memberCount" | "itemCount"> & { members?: { userId: string; role: GroupRole }[] })[];
  /** Sharing per item id. Items without an entry are treated as public catalog items owned by nobody. */
  items?: Record<string, ItemSharing>;
  featured?: FeaturedContent;
  roles?: PortalRole[];
  /** Who is signed in. Default: nobody. */
  signedIn?: string | null;
  /** Milliseconds each call waits, to see loading states. Default 0. */
  latency?: number;
}

export interface MemoryPortal extends PortalAdapter {
  /** Switch who is signed in (null for nobody). Components re-read through PortalProvider's refresh(). */
  signInAs(userId: string | null): void;
}

interface State {
  users: PortalUser[];
  groups: PortalGroup[];
  members: Map<string, { userId: string; role: GroupRole }[]>;
  items: Map<string, ItemSharing>;
  featured: FeaturedContent;
  roles: PortalRole[];
  signedIn: string | null;
  seq: number;
}

const now = () => new Date().toISOString();

export function createMemoryPortal(seed: MemoryPortalSeed): MemoryPortal {
  const s: State = {
    users: seed.users.map((u) => ({ ...u })),
    groups: [],
    members: new Map(),
    items: new Map(Object.entries(seed.items ?? {}).map(([k, v]) => [k, { ...v, groups: [...v.groups] }])),
    featured: { items: [...(seed.featured?.items ?? [])], groups: [...(seed.featured?.groups ?? [])] },
    roles: seed.roles ?? BUILT_IN_ROLES,
    signedIn: seed.signedIn ?? null,
    seq: 1,
  };
  for (const { members = [], ...g } of seed.groups ?? []) {
    s.groups.push({ ...g });
    const list = members.map((m) => ({ ...m }));
    if (!list.some((m) => m.userId === g.owner)) list.unshift({ userId: g.owner, role: "owner" });
    s.members.set(g.id, list);
  }
  const latency = seed.latency ?? 0;
  const wait = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        try {
          resolve(value());
        } catch (e) {
          reject(e);
        }
      }, latency),
    );

  function self(): PortalSelf | null {
    const u = s.users.find((x) => x.id === s.signedIn);
    if (!u || u.status !== "active") return null;
    const groups = [...s.members].filter(([, list]) => list.some((m) => m.userId === u.id)).map(([id]) => id);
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
  const membersOf = (id: string) => s.members.get(id) ?? [];
  const isMember = (me: PortalSelf | null, id: string) => !!me && membersOf(id).some((m) => m.userId === me.id);

  function groupVisible(me: PortalSelf | null, g: PortalGroup): boolean {
    if (g.access === "public") return true;
    if (!me) return false;
    return g.access === "org" || isMember(me, g.id) || can(me, "groups:manage-any");
  }
  function itemVisible(me: PortalSelf | null, id: string): boolean {
    const it = s.items.get(id);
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
    const itemCount = [...s.items].filter(([id, it]) => it.groups.includes(g.id) && itemVisible(me, id)).length;
    return { ...g, memberCount: membersOf(g.id).length, itemCount };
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
  const admins = () => s.users.filter((u) => u.status === "active" && privilegesOf(u.role, s.roles).includes("members:manage"));

  const portal: MemoryPortal = {
    signInAs(userId) {
      s.signedIn = userId;
    },
    me: () => wait(self),
    roles: () => wait(() => s.roles.map((r) => ({ ...r, privileges: [...r.privileges] }))),

    listUsers: (q = {}) =>
      wait(() => {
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
      wait(() => {
        const me = need();
        needPrivilege(me, "members:manage", "invite members");
        const email = inv.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new PortalError("Enter an email address like name@example.org.");
        if (s.users.some((u) => u.email?.toLowerCase() === email)) throw new PortalError(`${email} is already a member or invited.`, 409);
        if (!s.roles.some((r) => r.id === inv.role)) throw new PortalError("Choose one of the organization's roles.");
        const u: PortalUser = { id: `u${s.seq++}`, email, name: inv.name?.trim() || undefined, role: inv.role, status: "invited", created: now() };
        s.users.push(u);
        return { ...u };
      }),
    updateUser: (id, patch) =>
      wait(() => {
        const me = need();
        needPrivilege(me, "members:manage", "change members");
        const u = s.users.find((x) => x.id === id);
        if (!u) throw new PortalError("That member doesn't exist.", 404);
        if (patch.role && !s.roles.some((r) => r.id === patch.role)) throw new PortalError("Choose one of the organization's roles.");
        const next = { ...u, ...patch };
        const wasAdmin = admins().some((a) => a.id === id);
        const staysAdmin = next.status === "active" && privilegesOf(next.role, s.roles).includes("members:manage");
        if (wasAdmin && !staysAdmin && admins().length === 1) throw new PortalError("The organization needs at least one administrator.", 409);
        Object.assign(u, patch);
        return { ...u };
      }),
    removeUser: (id) =>
      wait(() => {
        const me = need();
        needPrivilege(me, "members:manage", "remove members");
        if (admins().length === 1 && admins()[0]!.id === id) throw new PortalError("The organization needs at least one administrator.", 409);
        if (s.groups.some((g) => g.owner === id)) throw new PortalError("They own groups. Give those groups to someone else first.", 409);
        if ([...s.items.values()].some((it) => it.owner === id)) throw new PortalError("They own items. Give those items to someone else first.", 409);
        s.users = s.users.filter((u) => u.id !== id);
        for (const [gid, list] of s.members)
          s.members.set(
            gid,
            list.filter((m) => m.userId !== id),
          );
      }),

    listGroups: (q = {}) =>
      wait(() => {
        const me = self();
        const text = q.query?.trim().toLowerCase();
        return s.groups
          .filter((g) => groupVisible(me, g) && (!q.member || isMember(me, g.id)))
          .filter((g) => !text || `${g.title} ${g.summary ?? ""} ${(g.tags ?? []).join(" ")}`.toLowerCase().includes(text))
          .map((g) => withCounts(me, g));
      }),
    getGroup: (id) =>
      wait(() => {
        const me = self();
        const g = s.groups.find((x) => x.id === id);
        return g && groupVisible(me, g) ? withCounts(me, g) : null;
      }),
    createGroup: (input) =>
      wait(() => {
        const me = need();
        needPrivilege(me, "groups:create", "create groups");
        const title = input.title.trim();
        if (!title) throw new PortalError("Give the group a name.");
        if (s.groups.some((g) => g.title.toLowerCase() === title.toLowerCase() && g.owner === me.id))
          throw new PortalError("You already own a group with that name.", 409);
        const g: PortalGroup = { ...input, title, id: `g${s.seq++}`, owner: me.id, created: now() };
        s.groups.push(g);
        s.members.set(g.id, [{ userId: me.id, role: "owner" }]);
        return withCounts(me, g);
      }),
    updateGroup: (id, patch) =>
      wait(() => {
        const me = need();
        const g = findGroup(me, id);
        needManage(me, g);
        if (patch.title !== undefined && !patch.title.trim()) throw new PortalError("Give the group a name.");
        Object.assign(g, patch, patch.title ? { title: patch.title.trim() } : {});
        return withCounts(me, g);
      }),
    deleteGroup: (id) =>
      wait(() => {
        const me = need();
        const g = findGroup(me, id);
        if (g.owner !== me.id && !can(me, "groups:manage-any")) throw new PortalError("Only the group's owner can delete it.", 403);
        s.groups = s.groups.filter((x) => x.id !== id);
        s.members.delete(id);
        for (const it of s.items.values()) it.groups = it.groups.filter((x) => x !== id);
        s.featured.groups = s.featured.groups.filter((x) => x !== id);
      }),
    groupMembers: (id) =>
      wait(() => {
        findGroup(self(), id);
        return memberList(id);
      }),
    addGroupMembers: (id, userIds) =>
      wait(() => {
        const me = need();
        const g = findGroup(me, id);
        needManage(me, g);
        const list = membersOf(id);
        for (const uid of userIds) {
          const u = s.users.find((x) => x.id === uid && x.status !== "disabled");
          if (!u) throw new PortalError("Only members of the organization can join a group.", 404);
          if (!list.some((m) => m.userId === uid)) list.push({ userId: uid, role: "member" });
        }
        s.members.set(id, list);
        return memberList(id);
      }),
    setGroupMemberRole: (id, userId, role) =>
      wait(() => {
        const me = need();
        const g = findGroup(me, id);
        needManage(me, g);
        const m = membersOf(id).find((x) => x.userId === userId);
        if (!m) throw new PortalError("They aren't in this group.", 404);
        if (m.role === "owner") throw new PortalError("The owner's role can't change.", 409);
        m.role = role;
        return memberList(id);
      }),
    removeGroupMember: (id, userId) =>
      wait(() => {
        const me = need();
        const g = findGroup(me, id);
        if (userId !== me.id) needManage(me, g);
        if (g.owner === userId) throw new PortalError("The owner can't leave or be removed. Delete the group instead.", 409);
        s.members.set(
          id,
          membersOf(id).filter((m) => m.userId !== userId),
        );
        return memberList(id);
      }),
    joinGroup: (id) =>
      wait(() => {
        const me = need();
        const g = findGroup(me, id);
        needPrivilege(me, "groups:join", "join groups");
        if (g.join !== "open") throw new PortalError("This group is by invitation. Ask its owner to add you.", 403);
        if (!isMember(me, id)) membersOf(id).push({ userId: me.id, role: "member" });
      }),
    leaveGroup: (id) =>
      wait(() => {
        const me = need();
        const g = findGroup(me, id);
        if (g.owner === me.id) throw new PortalError("The owner can't leave or be removed. Delete the group instead.", 409);
        s.members.set(
          id,
          membersOf(id).filter((m) => m.userId !== me.id),
        );
      }),
    groupItems: (id) =>
      wait(() => {
        const me = self();
        findGroup(me, id);
        return [...s.items].filter(([iid, it]) => it.groups.includes(id) && itemVisible(me, iid)).map(([iid]) => iid);
      }),

    getSharing: (itemId) =>
      wait(() => {
        const me = self();
        const it = s.items.get(itemId);
        return it && canEditItem(me, it) ? visibleSharing(me, it) : null;
      }),
    setSharing: (itemId, next) =>
      wait(() => {
        const me = need();
        const it = s.items.get(itemId);
        if (!it || !itemVisible(me, itemId)) throw new PortalError("That item doesn't exist or isn't shared with you.", 404);
        if (!canEditItem(me, it)) throw new PortalError("Only the item's owner or an administrator can change its sharing.", 403);
        if (!shareLevels(me).includes(next.access)) throw new PortalError("Your role doesn't allow sharing that widely.", 403);
        const hidden = it.groups.filter((gid) => !s.groups.some((g) => g.id === gid && groupVisible(me, g)));
        const added = next.groups.filter((gid) => !it.groups.includes(gid));
        if (added.length && !can(me, "share:groups")) throw new PortalError("Your role doesn't allow sharing with groups.", 403);
        for (const gid of added) {
          findGroup(me, gid);
          if (!isMember(me, gid) && !can(me, "groups:manage-any")) throw new PortalError("You can only share with groups you belong to.", 403);
        }
        // Groups this person can't see stay as they were: saving never removes a share they couldn't know about.
        it.access = next.access;
        it.groups = [...new Set([...next.groups, ...hidden])];
        return visibleSharing(me, it);
      }),
    myItems: () =>
      wait(() => {
        const me = need();
        return [...s.items].filter(([, it]) => it.owner === me.id).map(([id]) => id);
      }),

    getFeatured: () =>
      wait(() => {
        const me = self();
        return {
          items: s.featured.items.filter((id) => itemVisible(me, id)),
          groups: s.featured.groups.filter((id) => s.groups.some((g) => g.id === id && groupVisible(me, g))),
        };
      }),
    setFeatured: (f) =>
      wait(() => {
        const me = need();
        needPrivilege(me, "portal:configure", "change the home page");
        for (const id of f.items)
          if (s.items.get(id) && s.items.get(id)!.access !== "public") throw new PortalError("Only items shared with everyone can be featured.");
        for (const id of f.groups) if (findGroup(me, id).access !== "public") throw new PortalError("Only groups everyone can see can be featured.");
        s.featured = { items: [...new Set(f.items)], groups: [...new Set(f.groups)] };
        return { ...s.featured };
      }),
  };
  return portal;
}
