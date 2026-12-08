// Clerk adapter for regolith-ui's sign-in components.
// Import from "@earthal-labs/regolith-ui/clerk"; needs @clerk/react (an optional peer dependency).
import { useAuth as useClerkAuth, useClerk, useUser } from "@clerk/react";
import { useMemo } from "react";
import type { AuthAdapter } from "./auth/AuthContext";

export interface ClerkAdapterOptions {
  /**
   * Where to read the user's roles. Default: their role in the active Clerk organization
   * (e.g. "org:admin", "org:member") plus any `roles` array in the user's public metadata.
   */
  roles?: (info: { orgRole: string | null | undefined; publicMetadata: Record<string, unknown> }) => string[];
  /** A Clerk JWT template for the data token (getToken({ template })). Default: the session token. */
  tokenTemplate?: string;
}

function defaultRoles({ orgRole, publicMetadata }: { orgRole: string | null | undefined; publicMetadata: Record<string, unknown> }): string[] {
  const fromMeta = Array.isArray(publicMetadata.roles) ? publicMetadata.roles.filter((r): r is string => typeof r === "string") : [];
  return [...(orgRole ? [orgRole] : []), ...fromMeta];
}

/**
 * An AuthAdapter from Clerk's hooks. Use inside <ClerkProvider>:
 *
 *   const auth = useClerkAdapter();
 *   <AuthProvider adapter={auth}>…</AuthProvider>   or   <CatalogPortalApp auth={auth} … />
 */
export function useClerkAdapter({ roles = defaultRoles, tokenTemplate }: ClerkAdapterOptions = {}): AuthAdapter {
  const { isLoaded, isSignedIn, getToken, orgRole } = useClerkAuth();
  const { user } = useUser();
  const clerk = useClerk();
  return useMemo<AuthAdapter>(() => {
    const signedIn = isLoaded && isSignedIn && !!user;
    return {
      status: !isLoaded ? "loading" : signedIn ? "signed-in" : "signed-out",
      user: signedIn
        ? {
            id: user.id,
            name: user.fullName ?? user.username ?? undefined,
            email: user.primaryEmailAddress?.emailAddress,
            imageUrl: user.hasImage ? user.imageUrl : undefined,
            roles: roles({ orgRole, publicMetadata: (user.publicMetadata ?? {}) as Record<string, unknown> }),
          }
        : null,
      signIn: () => clerk.openSignIn(),
      signOut: () => void clerk.signOut(),
      getToken: () => getToken(tokenTemplate ? { template: tokenTemplate } : undefined),
    };
  }, [isLoaded, isSignedIn, user, orgRole, clerk, getToken, roles, tokenTemplate]);
}
