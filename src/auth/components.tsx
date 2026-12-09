import { Lock, LogIn } from "lucide-react";
import type { ReactNode } from "react";
import type { PortolanCollection } from "../catalog/types";
import { Dropdown } from "../ui/Dropdown";
import { canAccess, collectionAccess, hasRole, useAuth } from "./AuthContext";
import { Thumbnail } from "../ui/Thumbnail";
import { useOptionalPortal } from "../portal/PortalContext";
import type { Privilege } from "../portal/types";

/** Shows its children only to a signed-in user. */
export function SignedIn({ children }: { children?: ReactNode }) {
  return useAuth()?.status === "signed-in" ? <>{children}</> : null;
}

/** Shows its children only when nobody is signed in. */
export function SignedOut({ children }: { children?: ReactNode }) {
  return useAuth()?.status === "signed-out" ? <>{children}</> : null;
}

export interface CanProps {
  /** One role, or any of several, from the sign-in provider. */
  role?: string | string[];
  /**
   * One portal privilege, or any of several (e.g. "members:manage"), from the <PortalProvider>'s member. When both
   * role and privilege are given, either is enough.
   */
  privilege?: Privilege | Privilege[];
  /** Shown instead when the user lacks the role. */
  fallback?: ReactNode;
  children?: ReactNode;
}

/**
 * Shows its children only to users with a role or a portal privilege, e.g. the Invite button for "members:manage".
 * UI only: the server must check every request too.
 */
export function Can({ role, privilege, fallback = null, children }: CanProps) {
  const auth = useAuth();
  const portal = useOptionalPortal();
  const allowed = (role !== undefined && hasRole(auth?.user, role)) || (privilege !== undefined && !!portal?.can(privilege));
  return <>{allowed ? children : fallback}</>;
}

function initials(name: string | undefined, email: string | undefined): string {
  const source = name?.trim() || email?.split("@")[0] || "?";
  return source
    .split(/[\s._-]+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export interface UserMenuProps {
  /** More menu entries (profile, settings…). */
  items?: { label: string; onSelect: () => void }[];
}

/** A Sign in button, or the signed-in user's avatar with a menu (their name, your entries, Sign out). */
export function UserMenu({ items = [] }: UserMenuProps) {
  const auth = useAuth();
  if (!auth || auth.status === "loading") return null;
  if (auth.status === "signed-out" || !auth.user) {
    return (
      <button type="button" className="rgl-button" onClick={auth.signIn}>
        <LogIn size={16} aria-hidden="true" /> Sign in
      </button>
    );
  }
  const u = auth.user;
  return (
    <Dropdown
      label={`Account: ${u.name ?? u.email ?? "signed in"}`}
      triggerClassName="rgl-avatar-button"
      trigger={
        <Thumbnail
          className="rgl-avatar"
          src={u.imageUrl}
          fallback={
            <span className="rgl-avatar" aria-hidden="true">
              {initials(u.name, u.email)}
            </span>
          }
        />
      }
      items={[{ group: u.name ?? u.email ?? "Account", items: [...items, { label: "Sign out", onSelect: auth.signOut }] }]}
    />
  );
}

export interface AccessBadgeProps {
  collection: Pick<PortolanCollection, "raw">;
}

/**
 * A small "Restricted" badge on a collection that needs sign-in or a role, shown to a user who may open it. Renders
 * nothing for public collections, and nothing for ones the user can't open: those must not be shown at all.
 */
export function AccessBadge({ collection }: AccessBadgeProps) {
  const auth = useAuth();
  if (collectionAccess(collection).level === "public" || !canAccess(collection, auth?.user)) return null;
  return (
    <span className="rgl-badge">
      <Lock size={12} aria-hidden="true" />
      Restricted
    </span>
  );
}
