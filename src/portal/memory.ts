// An in-memory PortalAdapter for Storybook, tests and demos. It runs the same rules engine a real backend runs (see
// engine.ts and docs/portal-api.md). Never use it to protect anything: everything lives in the browser.
import { createPortalEngine, emptyPortalState, type PortalEngine, type PortalState } from "./engine";
import { BUILT_IN_ROLES } from "./privileges";
import {
  PortalError,
  type ActivityEntry,
  type FeaturedContent,
  type HealthFinding,
  type HealthReport,
  type OrganizationSettings,
  type UsageReport,
  type GroupRole,
  type ItemDetailsEdit,
  type ItemSharing,
  type PortalAdapter,
  type PortalGroup,
  type PortalRole,
  type PortalUser,
  type PortalSelf,
  type ProfileEdit,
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
  /** Organization rules (Access). */
  settings?: OrganizationSettings;
  /** Past activity, oldest first. */
  activity?: ActivityEntry[];
  /**
   * Turn on the dataset and catalog extras a deploy adds: Delete, Restore and Save style on datasets (recorded only:
   * the catalog itself doesn't change), a catalog check with these findings, and usage. Default off.
   */
  extras?: { findings?: HealthFinding[]; usage?: UsageReport };
}

export interface MemoryPortal extends PortalAdapter {
  /** Switch who is signed in (null for nobody). Components re-read through PortalProvider's refresh(). */
  signInAs(userId: string | null): void;
  /** A copy of the current state, in the form a backend stores. */
  toState(): PortalState;
  updateItemDetails(itemId: string, details: ItemDetailsEdit): Promise<void>;
  updateMe(patch: ProfileEdit): Promise<PortalSelf>;
  /** The details last saved for an item through updateItemDetails (the memory portal has no catalog to write). */
  itemDetails(itemId: string): ItemDetailsEdit | undefined;
}

/** Turn a readable seed into a PortalState. */
export function seedPortalState(seed: Omit<MemoryPortalSeed, "signedIn" | "latency">): PortalState {
  const state = emptyPortalState(seed.roles ?? BUILT_IN_ROLES);
  state.users = seed.users.map((u) => ({ ...u }));
  state.items = Object.fromEntries(Object.entries(seed.items ?? {}).map(([k, v]) => [k, { ...v, groups: [...v.groups] }]));
  state.featured = { ...(seed.featured ?? {}), items: [...(seed.featured?.items ?? [])], groups: [...(seed.featured?.groups ?? [])] };
  if (seed.settings) state.settings = { ...seed.settings };
  if (seed.activity) state.activity = seed.activity.map((a) => ({ ...a }));
  for (const { members = [], ...g } of seed.groups ?? []) {
    state.groups.push({ ...g });
    const list = members.map((m) => ({ ...m }));
    if (!list.some((m) => m.userId === g.owner)) list.unshift({ userId: g.owner, role: "owner" });
    state.members[g.id] = list;
  }
  return state;
}

type AdapterMethod = keyof PortalAdapter;
type Method<K extends AdapterMethod> = NonNullable<PortalAdapter[K]>;

export function createMemoryPortal(seed: MemoryPortalSeed): MemoryPortal {
  let state = seedPortalState(seed);
  let signedIn = seed.signedIn ?? null;
  let seq = 1;
  const latency = seed.latency ?? 0;
  const details_ = new Map<string, ItemDetailsEdit>();
  const newId = (kind: "user" | "group") => `${kind === "user" ? "u" : "g"}${seq++}`;
  const sleep = () => new Promise<void>((resolve) => setTimeout(resolve, latency));

  // Each call gets a fresh engine for whoever is signed in, and keeps its state only if the call succeeded.
  const call =
    <K extends AdapterMethod>(name: K) =>
    async (...args: Parameters<Method<K>>): Promise<Awaited<ReturnType<Method<K>>>> => {
      await sleep();
      const engine: PortalEngine = createPortalEngine(state, { userId: signedIn, newId });
      const value = await (engine[name] as (...a: unknown[]) => ReturnType<Method<K>>)(...args);
      if (engine.changed()) state = engine.toState();
      return value;
    };

  return {
    signInAs(userId) {
      signedIn = userId;
    },
    toState: () => structuredClone(state),
    me: call("me"),
    roles: call("roles"),
    listUsers: call("listUsers"),
    inviteUser: call("inviteUser"),
    inviteUsers: call("inviteUsers"),
    updateUser: call("updateUser"),
    removeUser: call("removeUser"),
    deleteAccount: call("deleteAccount"),
    updateMe: call("updateMe"),
    listGroups: call("listGroups"),
    getGroup: call("getGroup"),
    createGroup: call("createGroup"),
    updateGroup: call("updateGroup"),
    deleteGroup: call("deleteGroup"),
    groupMembers: call("groupMembers"),
    addGroupMembers: call("addGroupMembers"),
    setGroupMemberRole: call("setGroupMemberRole"),
    removeGroupMember: call("removeGroupMember"),
    joinGroup: call("joinGroup"),
    leaveGroup: call("leaveGroup"),
    groupItems: call("groupItems"),
    getSharing: call("getSharing"),
    setSharing: call("setSharing"),
    myItems: call("myItems"),
    getItemOwner: call("getItemOwner"),
    listItemOwners: call("listItemOwners"),
    setItemOwner: call("setItemOwner"),
    getFeatured: call("getFeatured"),
    setFeatured: call("setFeatured"),
    getSettings: call("getSettings"),
    setSettings: call("setSettings"),
    saveRole: call("saveRole"),
    deleteRole: call("deleteRole"),
    listActivity: call("listActivity"),
    async updateItemDetails(itemId, details) {
      await sleep();
      const engine = createPortalEngine(state, { userId: signedIn });
      if (!engine.canEditItemDetails(itemId)) throw new PortalError("Only the item's owner or an administrator can edit its details.", 403);
      details_.set(itemId, { ...details_.get(itemId), ...details });
    },
    itemDetails: (itemId) => details_.get(itemId),
    ...(seed.extras ? extras(seed.extras) : {}),
  };

  /** Deploy extras, against the same engine: who may is the engine's rule; the catalog itself stays as it is. */
  function extras(opts: NonNullable<MemoryPortalSeed["extras"]>): Partial<PortalAdapter> {
    let health: HealthReport = { checked: null, state: "idle", findings: [] };
    const asEditor = async (itemId: string, then: (engine: PortalEngine) => void) => {
      await sleep();
      const engine = createPortalEngine(state, { userId: signedIn });
      if (!engine.canEditItemDetails(itemId)) throw new PortalError("Only the item's owner or an administrator can do that.", 403);
      then(engine);
      if (engine.changed()) state = engine.toState();
    };
    const admin = async () => {
      await sleep();
      const me = await createPortalEngine(state, { userId: signedIn }).me();
      if (!me?.privileges.includes("portal:configure")) throw new PortalError("Only administrators can see that.", 403);
    };
    return {
      deleteItem: (id) =>
        asEditor(id, (e) => {
          if (e.canEditItem(id)) void e.removeItem(id);
          else e.record("item.delete", { id, kind: "item" });
        }),
      restoreItemVersion: (id, version) => asEditor(id, (e) => e.record("item.restore", { id, kind: "item" }, version)),
      saveItemStyle: (id, style) => asEditor(id, (e) => e.record("item.style", { id, kind: "item" }, style.title)),
      updateItemThumbnail: (id) => asEditor(id, (e) => e.record("item.edit", { id, kind: "item" }, "thumbnail")),
      catalogHealth: async () => {
        await admin();
        return { ...health, findings: [...health.findings] };
      },
      checkCatalog: async () => {
        await admin();
        health = { ...health, state: "running" };
        setTimeout(() => (health = { checked: new Date().toISOString(), state: "idle", findings: opts.findings ?? [] }), Math.max(1500, latency * 4));
        return { ...health };
      },
      ...(opts.usage
        ? {
            usage: async () => {
              await admin();
              return { ...opts.usage };
            },
          }
        : {}),
    };
  }
}
