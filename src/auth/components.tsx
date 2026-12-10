import { Lock, LogIn } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { PortolanCollection } from "../catalog/types";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { canAccess, collectionAccess, hasRole, useAuth } from "./AuthContext";
import { Thumbnail } from "../ui/Thumbnail";
import { ConfirmDialog } from "../ui/ConfirmDialog";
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
  /** More menu entries (pages such as My content and Settings), above Sign out. An entry with `href` is a link. */
  items?: MenuItem[];
}

/**
 * A Sign in button, or the signed-in user's avatar with a menu (their name, your entries, Sign out). Without a sign-in
 * provider, the portal's member (a <PortalProvider>) is shown with your entries and no Sign out.
 */
export function UserMenu({ items = [] }: UserMenuProps) {
  const auth = useAuth();
  const portal = useOptionalPortal();
  // Sign out asks first, as it does on the Account page.
  const [asking, setAsking] = useState(false);
  if (auth?.status === "loading") return null;
  if (auth && (auth.status === "signed-out" || !auth.user)) {
    return (
      <button type="button" className="rgl-button" onClick={auth.signIn}>
        <LogIn size={16} aria-hidden="true" /> Sign in
      </button>
    );
  }
  const u = auth?.user ?? portal?.self;
  if (!u) return null;
  const entries = auth ? [...items, { label: "Sign out", onSelect: () => setAsking(true) }] : items;
  if (!entries.length) return null;
  return (
    <>
      <Dropdown
        label={`Account: ${u.name ?? u.email ?? "signed in"}`}
        triggerClassName="rgl-avatar-button"
        trigger={
          <Thumbnail
            className="rgl-avatar"
            src={u.imageUrl}
            fallback={
              <span className="rgl-avatar" aria-hidden="true">
                {/* Trimmed to the capitals, so the letters sit in the optical middle of the circle. */}
                <span className="rgl-trim">{initials(u.name, u.email)}</span>
              </span>
            }
          />
        }
        items={[{ group: u.name ?? u.email ?? "Account", items: entries }]}
      />
      {auth ? (
        <ConfirmDialog open={asking} onClose={() => setAsking(false)} heading="Sign out?" confirmLabel="Sign out" onConfirm={() => auth.signOut()}>
          <p>You&rsquo;ll need to sign in again to see your content and groups on this device.</p>
        </ConfirmDialog>
      ) : null}
    </>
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
