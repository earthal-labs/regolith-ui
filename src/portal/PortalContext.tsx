import { ItemOwnersContext, type ItemByline } from "../discovery/itemOwners";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type DependencyList, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { BUILT_IN_ROLES, can as canDo } from "./privileges";
import type { PortalAdapter, PortalRole, PortalSelf, Privilege } from "./types";

export interface PortalContextValue {
  adapter: PortalAdapter;
  /** The signed-in member, null when nobody is, undefined while loading. */
  self: PortalSelf | null | undefined;
  roles: PortalRole[];
  /** Whether the signed-in member holds a privilege (any of several). */
  can: (privilege: Privilege | Privilege[]) => boolean;
  /** Read the member and roles again, e.g. after a role change. */
  refresh: () => void;
  /** Bumps whenever something changes through a portal component, so lists can reload. */
  version: number;
  /** Tell other portal components that data changed (sharing, groups, members). */
  changed: () => void;
}

const PortalContext = /* @__PURE__ */ createContext<PortalContextValue | null>(null);

export interface PortalProviderProps {
  /** The portal backend, such as `createHttpPortal(...)` or the in-memory demo. */
  adapter: PortalAdapter;
  /** The app; any part of it can then call `usePortal`. */
  children?: ReactNode;
}

/**
 * Gives portal components (sharing, groups, members, featured content) their backend. Inside an `<AuthProvider>`, it
 * reloads the member whenever someone signs in or out.
 */
export function PortalProvider({ adapter, children }: PortalProviderProps) {
  const auth = useAuth();
  const [self, setSelf] = useState<PortalSelf | null | undefined>(undefined);
  const [roles, setRoles] = useState<PortalRole[]>(BUILT_IN_ROLES);
  const [tick, setTick] = useState(0);
  const [version, setVersion] = useState(0);
  const authKey = auth ? `${auth.status}:${auth.user?.id ?? ""}` : "none";

  useEffect(() => {
    if (auth?.status === "loading") return;
    let live = true;
    Promise.all([adapter.me(), adapter.roles().catch(() => BUILT_IN_ROLES)])
      .then(([me, r]) => {
        if (!live) return;
        setSelf(me);
        setRoles(r.length ? r : BUILT_IN_ROLES);
      })
      .catch(() => live && setSelf(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- authKey stands for auth
  }, [adapter, authKey, tick]);

  // Every item's owner, for cards and item pages: read again after any change (an owner change, a new item).
  const [owners, setOwners] = useState<Record<string, ItemByline> | null>(null);
  useEffect(() => {
    if (!adapter.listItemOwners || self === undefined) return;
    let live = true;
    adapter
      .listItemOwners()
      .then((all) => {
        if (!live) return;
        const named: Record<string, ItemByline> = {};
        for (const [id, o] of Object.entries(all ?? {})) if (o?.name) named[id] = { name: o.name, ...(o.imageUrl ? { image: o.imageUrl } : {}) };
        setOwners(named);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [adapter, self, version]);

  const value = useMemo<PortalContextValue>(
    () => ({
      adapter,
      self,
      roles,
      can: (p) => canDo(self, p),
      refresh: () => setTick((t) => t + 1),
      version,
      changed: () => setVersion((v) => v + 1),
    }),
    [adapter, self, roles, version],
  );
  return (
    <PortalContext.Provider value={value}>
      <ItemOwnersContext.Provider value={owners}>{children}</ItemOwnersContext.Provider>
    </PortalContext.Provider>
  );
}

/** The portal, or throws outside a `<PortalProvider>`. */
export function usePortal(): PortalContextValue {
  const v = useContext(PortalContext);
  if (!v) throw new Error("Portal components need a <PortalProvider>.");
  return v;
}

/** The portal, or null outside a `<PortalProvider>` (for components that also work without one). */
export function useOptionalPortal(): PortalContextValue | null {
  return useContext(PortalContext);
}

export interface PortalQuery<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Runs a portal call and keeps its result, reloading when deps change or another portal component reports a change.
 * A stale answer (from before the last change) is dropped.
 */
export function usePortalQuery<T>(run: (adapter: PortalAdapter) => Promise<T>, deps: DependencyList): PortalQuery<T> {
  const { adapter, version, self } = usePortal();
  const [state, setState] = useState<{ data: T | undefined; error: string | null; loading: boolean }>({ data: undefined, error: null, loading: true });
  const [tick, setTick] = useState(0);
  const runRef = useRef(run);
  runRef.current = run;
  const selfKey = self === undefined ? "loading" : (self?.id ?? "") + ":" + (self?.role ?? "");

  useEffect(() => {
    if (selfKey === "loading") return;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    runRef
      .current(adapter)
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((e: unknown) => live && setState((s) => ({ data: s.data, error: e instanceof Error ? e.message : String(e), loading: false })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller's deps
  }, [adapter, version, tick, selfKey, ...deps]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
