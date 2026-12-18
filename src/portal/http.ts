// A PortalAdapter that speaks the REST contract in docs/portal-api.md. A backend implements those routes once and
// every portal component works against it.
import type { FetchLike } from "../catalog/load";
import { PortalError, type NarrowerLayer, type PortalAdapter } from "./types";

export interface HttpPortalOptions {
  /** Where the routes live, e.g. "/api/portal" or "https://example.org/api/portal". */
  baseUrl: string;
  /** Sends the session (cookies, bearer token): pass useAuthFetch()'s result. Default: the browser's fetch. */
  fetch?: FetchLike;
  /**
   * The optional routes the backend serves (docs/portal-api.md, "Optional routes"). Each turns on the matching
   * adapter methods, and with them the pages and buttons that use them. Default: none.
   */
  features?: PortalFeature[];
}

/**
 * Optional route families: "settings" (GET/PUT /settings), "roles" (POST/PUT/DELETE /roles), "activity" (GET /activity),
 * "delete" (DELETE /items/:id), "history" (POST /items/:id/restore), "styles" (POST /items/:id/styles), "health"
 * (GET/POST /health), "usage" (GET /usage), "basemaps" (POST /basemaps, then a PUT of the file to the address it gives), "links"
 * (POST /items/:id/links, signed links to protected files), "tokens" (GET/POST /me/tokens, DELETE /me/tokens/:id).
 */
export type PortalFeature =
  "settings" | "roles" | "activity" | "delete" | "history" | "styles" | "health" | "usage" | "owner" | "thumbnail" | "basemaps" | "links" | "tokens";

const enc = encodeURIComponent;

/**
 * One JSON request against `baseUrl` + path: sends `body` as JSON, answers the parsed reply, and rejects with a
 * PortalError carrying the server's `message` (or a plain one for the status). Statuses in `nullOn` answer null.
 */
export function jsonCall(baseUrl: string, doFetch: FetchLike) {
  const base = baseUrl.replace(/\/+$/, "");
  return async function call<T>(method: string, path: string, body?: unknown, opts: { nullOn?: number[] } = {}): Promise<T> {
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method,
        headers: body === undefined ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new PortalError("Couldn't reach the server. Check your connection and try again.", 0);
    }
    if (opts.nullOn?.includes(res.status)) return null as T;
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let json: unknown = undefined;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      // not JSON: fall through to the status message
    }
    if (!res.ok) {
      const message =
        json && typeof json === "object" && typeof (json as { message?: unknown }).message === "string" ? (json as { message: string }).message : "";
      const layers =
        json && typeof json === "object" && Array.isArray((json as { layers?: unknown }).layers) ? (json as { layers: NarrowerLayer[] }).layers : undefined;
      throw new PortalError(message || statusMessage(res.status), res.status, layers);
    }
    return json as T;
  };
}

/** PUT a file to a (presigned) address, with progress. XHR, because fetch can't report upload progress. */
function putFile(url: string, file: File, headers: Record<string, string>, onProgress?: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new PortalError(statusMessage(xhr.status), xhr.status)));
    xhr.onerror = () => reject(new PortalError("Couldn't reach the server. Check your connection and try again.", 0));
    xhr.send(file);
  });
}

export function createHttpPortal({ baseUrl, fetch: doFetch = (u, i) => fetch(u, i), features = [] }: HttpPortalOptions): PortalAdapter {
  const call = jsonCall(baseUrl, doFetch);

  const query = (q: Record<string, string | boolean | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "" && v !== false) p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  const on = new Set(features);
  const optional: Partial<PortalAdapter> = {
    ...(on.has("settings") ? { getSettings: () => call("GET", "/settings"), setSettings: (settings) => call("PUT", "/settings", settings) } : {}),
    ...(on.has("roles")
      ? {
          saveRole: (role) => (role.id ? call("PUT", `/roles/${enc(role.id)}`, role) : call("POST", "/roles", role)),
          deleteRole: (id) => call("DELETE", `/roles/${enc(id)}`),
        }
      : {}),
    ...(on.has("activity") ? { listActivity: (o = {}) => call("GET", o.since ? `/activity?since=${encodeURIComponent(o.since)}` : "/activity") } : {}),
    ...(on.has("tokens")
      ? {
          listTokens: () => call("GET", "/me/tokens"),
          createToken: (token) => call("POST", "/me/tokens", token),
          revokeToken: (id) => call("DELETE", `/me/tokens/${enc(id)}`),
        }
      : {}),
    ...(on.has("links") ? { fileLinks: (id, days) => call("POST", `/items/${enc(id)}/links`, { days }) } : {}),
    ...(on.has("delete") ? { deleteItem: (id) => call("DELETE", `/items/${enc(id)}`) } : {}),
    ...(on.has("history") ? { restoreItemVersion: (id, version) => call("POST", `/items/${enc(id)}/restore`, { version }) } : {}),
    ...(on.has("owner")
      ? {
          getItemOwner: (id) => call("GET", `/items/${enc(id)}/owner`, undefined, { nullOn: [403, 404] }),
          listItemOwners: () => call("GET", "/items/owners"),
          setItemOwner: (id, userId) => call("PUT", `/items/${enc(id)}/owner`, { userId }),
        }
      : {}),
    ...(on.has("thumbnail") ? { updateItemThumbnail: (id, image) => call("PUT", `/items/${enc(id)}/thumbnail`, image) } : {}),
    ...(on.has("styles") ? { saveItemStyle: (id, style) => call("POST", `/items/${enc(id)}/styles`, style) } : {}),
    ...(on.has("health") ? { catalogHealth: () => call("GET", "/health"), checkCatalog: () => call("POST", "/health") } : {}),
    ...(on.has("usage") ? { usage: () => call("GET", "/usage") } : {}),
    ...(on.has("basemaps")
      ? {
          uploadBasemap: async (file: File, onProgress?: (fraction: number) => void) => {
            const slot = await call<{ upload: string; url: string; headers?: Record<string, string> }>("POST", "/basemaps", {
              name: file.name,
              size: file.size,
            });
            await putFile(slot.upload, file, slot.headers ?? {}, onProgress);
            return slot.url;
          },
        }
      : {}),
  };

  return {
    ...optional,
    me: () => call("GET", "/me", undefined, { nullOn: [401, 403, 404] }),
    roles: () => call("GET", "/roles"),
    listUsers: (q = {}) => call("GET", `/users${query({ query: q.query, role: q.role, status: q.status })}`),
    inviteUser: (inv) => call("POST", "/users", inv),
    inviteUsers: (invitations) => call("POST", "/users/bulk", { invitations }),
    updateUser: (id, patch) => call("PATCH", `/users/${enc(id)}`, patch),
    removeUser: (id) => call("DELETE", `/users/${enc(id)}`),
    deleteAccount: () => call("DELETE", "/me"),
    updateMe: (patch) => call("PATCH", "/me", patch),
    listGroups: (q = {}) => call("GET", `/groups${query({ query: q.query, member: q.member })}`),
    getGroup: (id) => call("GET", `/groups/${enc(id)}`, undefined, { nullOn: [403, 404] }),
    createGroup: (g) => call("POST", "/groups", g),
    updateGroup: (id, patch) => call("PATCH", `/groups/${enc(id)}`, patch),
    deleteGroup: (id) => call("DELETE", `/groups/${enc(id)}`),
    groupMembers: (id) => call("GET", `/groups/${enc(id)}/members`),
    addGroupMembers: (id, userIds) => call("POST", `/groups/${enc(id)}/members`, { userIds }),
    setGroupMemberRole: (id, userId, role) => call("PATCH", `/groups/${enc(id)}/members/${enc(userId)}`, { role }),
    removeGroupMember: (id, userId) => call("DELETE", `/groups/${enc(id)}/members/${enc(userId)}`),
    joinGroup: (id) => call("POST", `/groups/${enc(id)}/join`),
    leaveGroup: (id) => call("POST", `/groups/${enc(id)}/leave`),
    groupItems: (id) => call("GET", `/groups/${enc(id)}/items`),
    getSharing: (itemId) => call("GET", `/items/${enc(itemId)}/sharing`, undefined, { nullOn: [403, 404] }),
    setSharing: (itemId, sharing) => call("PUT", `/items/${enc(itemId)}/sharing`, sharing),
    myItems: () => call("GET", "/items/mine"),
    getFeatured: () => call("GET", "/featured"),
    setFeatured: (f) => call("PUT", "/featured", f),
    updateItemDetails: (id, details) => call("PATCH", `/items/${enc(id)}/details`, details),
  };
}

function statusMessage(status: number): string {
  if (status === 401) return "Your session has ended. Sign in again.";
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "That doesn't exist or isn't shared with you.";
  if (status === 409) return "That clashes with something that already exists.";
  if (status === 429) return "Too many requests. Wait a moment and try again.";
  if (status >= 500) return "The server had a problem. Try again in a minute.";
  return `The request failed (${status}).`;
}
