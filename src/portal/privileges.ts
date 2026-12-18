import { english, type Translate } from "../i18n/core";
import type { MessageKey } from "../i18n/messages";
import type { Access, GroupMember, ItemSharing, PortalGroup, PortalRole, PortalSelf, Privilege } from "./types";

/**
 * The built-in roles: Viewer, User, Publisher and Administrator. A backend may send its own
 * roles instead; components only look at privileges.
 */
export const BUILT_IN_ROLES: PortalRole[] = [
  {
    id: "viewer",
    title: "Viewer",
    description: "Sees what is shared with them and joins open groups.",
    privileges: ["groups:join", "members:view"],
  },
  {
    id: "contributor",
    title: "Contributor",
    description: "Also creates groups and shares items they own with groups and the organization.",
    privileges: ["groups:join", "members:view", "groups:create", "share:groups", "share:org", "content:edit-own"],
  },
  {
    id: "publisher",
    title: "Publisher",
    description: "Also adds data to the catalog and shares it publicly.",
    privileges: ["groups:join", "members:view", "groups:create", "share:groups", "share:org", "share:public", "content:edit-own", "content:create"],
  },
  {
    id: "administrator",
    title: "Administrator",
    description: "Manages members, every item and group, and the organization's settings.",
    privileges: [
      "groups:join",
      "members:view",
      "groups:create",
      "share:groups",
      "share:org",
      "share:public",
      "content:edit-own",
      "content:create",
      "content:edit-any",
      "groups:manage-any",
      "members:manage",
      "portal:configure",
    ],
  },
];

/** Privileges of a role id, from the given roles (default: the built-in ones). Unknown roles get none. */
export function privilegesOf(roleId: string, roles: PortalRole[] = BUILT_IN_ROLES): Privilege[] {
  return roles.find((r) => r.id === roleId)?.privileges ?? [];
}

/** Whether the person holds a privilege (any of several, when given a list). Nobody signed in holds none. */
export function can(self: Pick<PortalSelf, "privileges" | "status"> | null | undefined, privilege: Privilege | Privilege[]): boolean {
  if (!self || self.status !== "active") return false;
  const want = Array.isArray(privilege) ? privilege : [privilege];
  return want.some((p) => self.privileges.includes(p));
}

/** Whether the person may change an item's details and sharing, or delete it. */
export function canEditItem(self: PortalSelf | null | undefined, sharing: Pick<ItemSharing, "owner"> | null | undefined): boolean {
  if (!self || !sharing) return false;
  return can(self, "content:edit-any") || (sharing.owner === self.id && can(self, "content:edit-own"));
}

/** The access levels this person may give an item, narrowest first. "private" is always allowed. */
export function shareLevels(self: PortalSelf | null | undefined): Access[] {
  const out: Access[] = ["private"];
  if (can(self, "share:org")) out.push("org");
  if (can(self, "share:public")) out.push("public");
  return out;
}

/**
 * Whether the person may change a group (its details, members and their roles): its owner, a manager, or someone
 * who may manage any group.
 */
export function canManageGroup(self: PortalSelf | null | undefined, group: Pick<PortalGroup, "id" | "owner">, members?: GroupMember[]): boolean {
  if (!self || self.status !== "active") return false;
  if (can(self, "groups:manage-any") || group.owner === self.id) return true;
  return !!members?.some((m) => m.user.id === self.id && (m.role === "manager" || m.role === "owner"));
}

const ORDER: Record<Access, number> = { private: 0, org: 1, public: 2 };

/** The wider of two access levels. */
export function widerAccess(a: Access, b: Access): Access {
  return ORDER[a] >= ORDER[b] ? a : b;
}

/** Plain words for an access level, for an item or a group. */
export function accessLabel(access: Access, of: "item" | "group" = "item", t: Translate = english): string {
  if (access === "public") return t("access.everyone");
  if (access === "org") return t("site.organization");
  return of === "group" ? t("access.membersOnly") : t("access.ownerOnly");
}

const BUILT_IN_WORDS: Record<string, [MessageKey, MessageKey]> = {
  viewer: ["role.viewer", "role.viewerAbout"],
  contributor: ["role.contributor", "role.contributorAbout"],
  publisher: ["role.publisher", "role.publisherAbout"],
  administrator: ["role.administrator", "role.administratorAbout"],
};

/** A role's name and description in the interface language. Built-in roles are translated while they keep their English words; a renamed or custom role shows its own. */
export function roleWords(role: PortalRole, t: Translate = english): { title: string; description: string } {
  const keys = BUILT_IN_WORDS[role.id];
  const builtIn = BUILT_IN_ROLES.find((r) => r.id === role.id);
  return {
    title: keys && builtIn && role.title === builtIn.title ? t(keys[0]) : role.title,
    description: keys && builtIn && (role.description ?? "") === (builtIn.description ?? "") ? t(keys[1]) : (role.description ?? ""),
  };
}

/** The roles this person may give: those whose every privilege they hold themselves (all of them, for an administrator). */
export function rolesWithin(roles: PortalRole[], self: Pick<PortalSelf, "privileges" | "status"> | null | undefined): PortalRole[] {
  if (!self || self.status !== "active") return [];
  return roles.filter((r) => r.privileges.every((p) => self.privileges.includes(p)));
}
