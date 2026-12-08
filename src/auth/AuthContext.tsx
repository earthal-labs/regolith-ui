import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { PortolanCollection } from "../catalog/types";
import type { FetchLike } from "../catalog/load";

/** The signed-in person, as your auth provider describes them. */
export interface AuthUser {
  id: string;
  name?: string;
  email?: string;
  imageUrl?: string;
  /** Roles or permissions, e.g. ["viewer", "editor"] or an organization role. */
  roles: string[];
}

/**
 * What regolith-ui needs from an auth provider (Clerk, Auth0, Cognito, your own). Build one with a few lines
 * from your provider's hooks and pass it to <AuthProvider>.
 */
export interface AuthAdapter {
  status: "loading" | "signed-in" | "signed-out";
  user: AuthUser | null;
  signIn: () => void;
  signOut: () => void;
  /** A bearer token for data requests, if your backend checks tokens. Leave out when it uses cookies. */
  getToken?: () => Promise<string | null>;
}

const AuthContext = createContext<AuthAdapter | null>(null);

export interface AuthProviderProps {
  adapter: AuthAdapter;
  children?: ReactNode;
}

/** Makes the signed-in user available to UserMenu, Can, SignedIn and the access checks. */
export function AuthProvider({ adapter, children }: AuthProviderProps) {
  return <AuthContext.Provider value={adapter}>{children}</AuthContext.Provider>;
}

/** The current auth state, or null outside an <AuthProvider> (everything then behaves as public). */
export function useAuth(): AuthAdapter | null {
  return useContext(AuthContext);
}

export function hasRole(user: AuthUser | null | undefined, roles: string | string[]): boolean {
  if (!user) return false;
  const want = Array.isArray(roles) ? roles : [roles];
  return want.length === 0 || want.some((r) => user.roles.includes(r));
}

/** Access rule for a collection, from its `regolith:access` field. Collections without one are public. */
export interface CollectionAccess {
  level: "public" | "restricted";
  /** Roles that may use it; empty means any signed-in user. */
  roles: string[];
}

export function collectionAccess(c: Pick<PortolanCollection, "raw">): CollectionAccess {
  const raw = c.raw["regolith:access"] as { level?: string; roles?: unknown } | string | undefined;
  const level = (typeof raw === "string" ? raw : raw?.level) === "restricted" ? "restricted" : "public";
  const roles = typeof raw === "object" && Array.isArray(raw.roles) ? raw.roles.filter((r): r is string => typeof r === "string") : [];
  return { level, roles };
}

/** Whether this user may use a collection. A UI hint only: the server that serves the files must enforce it. */
export function canAccess(c: Pick<PortolanCollection, "raw">, user: AuthUser | null | undefined): boolean {
  const a = collectionAccess(c);
  if (a.level === "public") return true;
  return !!user && (a.roles.length === 0 || hasRole(user, a.roles));
}

/**
 * A fetch for <PortolanProvider fetch={...}> that sends the user's session with catalog requests:
 * cookies (for signed-cookie backends such as CloudFront) and, if the adapter has getToken, a bearer token.
 */
export function useAuthFetch(): FetchLike {
  const auth = useAuth();
  const getToken = auth?.getToken;
  return useCallback<FetchLike>(
    async (url, init) => {
      const headers = new Headers(init?.headers);
      const token = getToken ? await getToken() : null;
      if (token) headers.set("Authorization", `Bearer ${token}`);
      return fetch(url, { ...init, headers, credentials: "include" });
    },
    [getToken],
  );
}

/**
 * An in-memory adapter for demos, tests and Storybook: sign in as a fixed user with one click.
 * Never use it to protect anything.
 */
export function useDemoAuth(user: AuthUser, startSignedIn = false): AuthAdapter {
  const [signedIn, setSignedIn] = useState(startSignedIn);
  return useMemo(
    () => ({
      status: signedIn ? "signed-in" : "signed-out",
      user: signedIn ? user : null,
      signIn: () => setSignedIn(true),
      signOut: () => setSignedIn(false),
    }),
    [signedIn, user],
  );
}
