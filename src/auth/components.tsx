import { Lock, LogIn } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { PortolanCollection } from "../catalog/types";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { canAccess, collectionAccess, hasRole, useAuth } from "./AuthContext";
import { Avatar } from "../ui/Avatar";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { useOptionalPortal } from "../portal/PortalContext";
import type { Privilege } from "../portal/types";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";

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
   * One portal privilege, or any of several (e.g. "members:manage"), from the `<PortalProvider>`'s member. When both
   * role and privilege are given, either is enough.
   */
  privilege?: Privilege | Privilege[];
  /** Shown instead when the user lacks the role. */
  fallback?: ReactNode;
  /** Shown only when the signed-in person has the permission. */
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

/**
 * The name to show for the signed-in person, the same everywhere (user menu, Account, member lists), so their avatar
 * has the same initials and colour in each: the portal profile's name, then the sign-in provider's, then the email.
 */
export function displayName(...people: ({ name?: string | null; email?: string | null } | null | undefined)[]): string {
  for (const p of people) if (p?.name?.trim()) return p.name.trim();
  for (const p of people) if (p?.email?.trim()) return p.email.trim();
  return "You";
}

export interface UserMenuProps {
  /** More menu entries (pages such as My content and Account), above Sign out. An entry with `href` is a link. */
  items?: MenuItem[];
  /** End the menu with Sign out (default). Turn it off when an Account page in `items` has its own. */
  signOut?: boolean;
}

/**
 * A Sign in button, or the signed-in user's avatar with a menu (their name, your entries, Sign out). Without a sign-in
 * provider, the portal's member (a `<PortalProvider>`) is shown with your entries and no Sign out.
 */
export function UserMenu({ items = [], signOut = true }: UserMenuProps) {
  const t = useT();
  const auth = useAuth();
  const portal = useOptionalPortal();
  // Sign out asks first, as it does on the Account page.
  const [asking, setAsking] = useState(false);
  if (auth?.status === "loading") return null;
  if (auth && (auth.status === "signed-out" || !auth.user)) {
    return (
      <Button onClick={auth.signIn} icon={<LogIn size={16} aria-hidden="true" />}>
        {t("app.signIn")}
      </Button>
    );
  }
  const self = portal?.self;
  if (!auth?.user && !self) return null;
  const name = displayName(self, auth?.user);
  const picture = self?.imageUrl ?? auth?.user?.imageUrl;
  const entries = auth && signOut ? [...items, { label: t("app.signOut"), onSelect: () => setAsking(true) }] : items;
  if (!entries.length) return null;
  return (
    <>
      <Dropdown
        label={t("site.accountOf", { name })}
        triggerVariant="none"
        triggerClassName="rgl-avatar-button"
        labelAsText
        trigger={<Avatar name={name} src={picture} decorative />}
        items={[{ group: name, items: entries }]}
      />
      {auth && signOut ? (
        <ConfirmDialog
          open={asking}
          onClose={() => setAsking(false)}
          heading={t("app.signOutQ")}
          confirmLabel={t("app.signOut")}
          onConfirm={() => auth.signOut()}
        >
          <p>{t("app.youllNeedToSign")}</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}

export interface AccessBadgeProps {
  /** The collection whose `regolith:access` decides the badge. */
  collection: Pick<PortolanCollection, "raw">;
}

/**
 * A small "Restricted" badge on a collection that needs sign-in or a role, shown to a user who may open it. Renders
 * nothing for public collections, and nothing for ones the user can't open: those must not be shown at all.
 */
export function AccessBadge({ collection }: AccessBadgeProps) {
  const t = useT();
  const auth = useAuth();
  if (collectionAccess(collection).level === "public" || !canAccess(collection, auth?.user)) return null;
  return (
    <span className="rgl-badge">
      <Lock size={12} aria-hidden="true" />
      {t("app.restricted")}
    </span>
  );
}
