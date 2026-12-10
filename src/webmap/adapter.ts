// Where saved web maps live. A backend implements WebMapAdapter (or the REST routes in docs/webmap-api.md, used through
// createHttpWebMaps); the map viewer saves through it and the portal lists what it returns beside the catalog's datasets.
import type { FetchLike } from "../catalog/load";
import type { WebMap, WebMapRecord } from "../catalog/webmap";
import { jsonCall } from "../portal/http";
import { PortalError } from "../portal/types";

/**
 * Saved web maps. Like PortalAdapter, every list holds only what the current person may see: a map they can't open is
 * left out, and `get` answers null for it exactly as for one that doesn't exist. The backend checks every call.
 * Methods reject with an Error whose message is fit to show.
 */
export interface WebMapAdapter {
  /** Every map the current person may open, newest first. */
  list(): Promise<WebMapRecord[]>;
  /** Null when it doesn't exist or isn't shared with the current person. */
  get(id: string): Promise<WebMapRecord | null>;
  /** Save a new map, owned by the current person and shared with nobody yet. */
  create(map: WebMap): Promise<WebMapRecord>;
  /** Save over a map. With `revision`, refuses (409) when someone saved it since that revision was read. */
  update(id: string, map: WebMap, revision?: number): Promise<WebMapRecord>;
  remove(id: string): Promise<void>;
}

export interface HttpWebMapsOptions {
  /** Where the routes live, e.g. "/api/maps". */
  baseUrl: string;
  /** Sends the session: pass useAuthFetch()'s result. Default: the browser's fetch. */
  fetch?: FetchLike;
}

const enc = encodeURIComponent;

/** A WebMapAdapter for the REST routes in docs/webmap-api.md. */
export function createHttpWebMaps({ baseUrl, fetch: doFetch = (u, i) => fetch(u, i) }: HttpWebMapsOptions): WebMapAdapter {
  const call = jsonCall(baseUrl, doFetch);
  return {
    list: async () => {
      const out = await call<WebMapRecord[] | { maps?: WebMapRecord[] }>("GET", "");
      return Array.isArray(out) ? out : (out?.maps ?? []);
    },
    get: (id) => call("GET", `/${enc(id)}`, undefined, { nullOn: [403, 404] }),
    create: (map) => call("POST", "", { map }),
    update: (id, map, revision) => call("PUT", `/${enc(id)}`, revision === undefined ? { map } : { map, revision }),
    remove: (id) => call("DELETE", `/${enc(id)}`),
  };
}

export interface MemoryWebMapsOptions {
  /** Maps to start with. */
  maps?: WebMapRecord[];
  /** Who saves new maps. Without it, saving is refused as signed out. */
  owner?: WebMapRecord["owner"];
  /** Milliseconds each call waits, to see loading states. Default 0. */
  latency?: number;
}

/**
 * An in-memory WebMapAdapter for Storybook, tests and demos. Everyone sees every map; only its owner may save over or
 * delete it. Never use it to protect anything.
 */
export function createMemoryWebMaps({ maps = [], owner, latency = 0 }: MemoryWebMapsOptions = {}): WebMapAdapter {
  const store = new Map<string, WebMapRecord>(maps.map((r) => [r.id, structuredClone({ revision: 1, ...r, source: "saved" as const })]));
  let seq = 1;
  const wait = () => (latency ? new Promise((r) => setTimeout(r, latency)) : Promise.resolve());
  const view = (r: WebMapRecord): WebMapRecord => structuredClone({ ...r, canEdit: !!owner && r.owner?.id === owner.id });
  const mine = (id: string) => {
    const r = store.get(id);
    if (!r) throw new PortalError("That map doesn't exist or isn't shared with you.", 404);
    if (!owner || r.owner?.id !== owner.id) throw new PortalError("Only the map's owner can change it. Use Save as to keep your own copy.", 403);
    return r;
  };
  return {
    async list() {
      await wait();
      return [...store.values()].sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? "")).map(view);
    },
    async get(id) {
      await wait();
      const r = store.get(id);
      return r ? view(r) : null;
    },
    async create(map) {
      await wait();
      if (!owner) throw new PortalError("Sign in to save maps.", 401);
      const now = new Date().toISOString();
      const r: WebMapRecord = { id: `map-${seq++}`, map: structuredClone(map), owner, created: now, updated: now, revision: 1, source: "saved" };
      store.set(r.id, r);
      return view(r);
    },
    async update(id, map, revision) {
      await wait();
      const r = mine(id);
      if (revision !== undefined && revision !== r.revision)
        throw new PortalError("Someone saved this map after you opened it. Use Save as to keep your own copy.", 409);
      Object.assign(r, { map: structuredClone(map), updated: new Date().toISOString(), revision: (r.revision ?? 0) + 1 });
      return view(r);
    },
    async remove(id) {
      await wait();
      mine(id);
      store.delete(id);
    },
  };
}
