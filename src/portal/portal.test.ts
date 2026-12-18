import { describe, expect, it } from "vitest";
import { createHttpPortal } from "./http";
import { createMemoryPortal, type MemoryPortalSeed } from "./memory";
import { can, canEditItem, privilegesOf, shareLevels } from "./privileges";
import type { PortalSelf } from "./types";

const seed = (): MemoryPortalSeed => ({
  users: [
    { id: "ada", name: "Ada Admin", email: "ada@example.org", role: "administrator", status: "active" },
    { id: "pat", name: "Pat Publisher", email: "pat@example.org", role: "publisher", status: "active" },
    { id: "cora", name: "Cora Contributor", email: "cora@example.org", role: "contributor", status: "active" },
    { id: "vic", name: "Vic Viewer", email: "vic@example.org", role: "viewer", status: "active" },
    { id: "dee", name: "Dee Disabled", email: "dee@example.org", role: "publisher", status: "disabled" },
  ],
  groups: [
    { id: "secret", title: "Secret project", owner: "pat", access: "private", join: "invite", members: [{ userId: "cora", role: "member" }] },
    { id: "staff", title: "Staff", owner: "ada", access: "org", join: "open" },
    { id: "public", title: "Open data", owner: "ada", access: "public", join: "invite" },
  ],
  items: {
    parcels: { owner: "pat", access: "private", groups: ["secret"] },
    roads: { owner: "pat", access: "public", groups: [] },
    budget: { owner: "ada", access: "org", groups: ["staff"] },
  },
  featured: { items: ["roads", "parcels"], groups: ["public", "secret"] },
});

const self = (role: string, id = "x"): PortalSelf => ({ id, role, status: "active", privileges: privilegesOf(role), groups: [] });

describe("privileges", () => {
  it("builds up from viewer to administrator", () => {
    expect(can(self("viewer"), "content:create")).toBe(false);
    expect(can(self("publisher"), "content:create")).toBe(true);
    expect(can(self("publisher"), "members:manage")).toBe(false);
    expect(can(self("administrator"), ["portal:configure"])).toBe(true);
    expect(can(null, "groups:join")).toBe(false);
    expect(can({ ...self("administrator"), status: "disabled" }, "members:manage")).toBe(false);
  });
  it("lets owners edit their items and administrators edit any", () => {
    expect(canEditItem(self("publisher", "pat"), { owner: "pat" })).toBe(true);
    expect(canEditItem(self("publisher", "pat"), { owner: "ada" })).toBe(false);
    expect(canEditItem(self("viewer", "vic"), { owner: "vic" })).toBe(false);
    expect(canEditItem(self("administrator", "ada"), { owner: "pat" })).toBe(true);
  });
  it("limits how widely each role can share", () => {
    expect(shareLevels(self("viewer"))).toEqual(["private"]);
    expect(shareLevels(self("contributor"))).toEqual(["private", "org"]);
    expect(shareLevels(self("publisher"))).toEqual(["private", "org", "public"]);
  });
});

describe("memory portal: nothing restricted leaks", () => {
  it("hides private groups from non-members, and from people signed out", async () => {
    const p = createMemoryPortal(seed());
    expect((await p.listGroups()).map((g) => g.id)).toEqual(["public"]);
    p.signInAs("vic");
    expect((await p.listGroups()).map((g) => g.id)).toEqual(["staff", "public"]);
    expect(await p.getGroup("secret")).toBeNull();
    expect(await p.getGroup("nope")).toBeNull();
    await expect(p.groupMembers("secret")).rejects.toThrow("doesn't exist or isn't shared");
    await expect(p.groupItems("secret")).rejects.toThrow("doesn't exist or isn't shared");
    p.signInAs("cora");
    expect((await p.listGroups({ member: true })).map((g) => g.id)).toEqual(["secret"]);
  });
  it("counts only the items the person can see", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("vic");
    expect((await p.getGroup("staff"))?.itemCount).toBe(1);
    expect((await p.listGroups()).find((g) => g.id === "public")?.itemCount).toBe(0);
  });
  it("features only what the person can see", async () => {
    const p = createMemoryPortal(seed());
    // A featured group's items come with it, only those the reader may see: Parcels is private to Secret.
    expect(await p.getFeatured()).toEqual({ items: ["roads"], groups: ["public"], groupItems: { public: [] } });
    p.signInAs("cora");
    expect(await p.getFeatured()).toEqual({ items: ["roads", "parcels"], groups: ["public", "secret"], groupItems: { public: [], secret: ["parcels"] } });
  });
  it("shows sharing only to people who may change it, and never names groups they can't see", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("vic");
    expect(await p.getSharing("budget")).toBeNull();
    p.signInAs("pat");
    expect(await p.getSharing("parcels")).toEqual({ owner: "pat", access: "private", groups: ["secret"] });
    p.signInAs("ada");
    await p.setSharing("parcels", { access: "private", groups: ["secret", "staff"] });
    p.signInAs("pat");
    // Pat isn't in Staff, but Staff is org-visible, so Pat sees it.
    expect((await p.getSharing("parcels"))?.groups).toEqual(["secret", "staff"]);
  });
  it("keeps shares the saver can't see", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("ada");
    // Staff becomes members-only, and Pat isn't a member; an administrator shares Pat's item with it.
    await p.updateGroup("staff", { access: "private" });
    await p.setSharing("parcels", { access: "private", groups: ["secret", "staff"] });
    p.signInAs("pat");
    expect((await p.getSharing("parcels"))?.groups).toEqual(["secret"]);
    await p.setSharing("parcels", { access: "org", groups: [] });
    p.signInAs("ada");
    expect(await p.getSharing("parcels")).toMatchObject({ access: "org", groups: ["staff"] });
  });
});

describe("memory portal: permissions", () => {
  it("refuses sharing wider than the role allows, and with groups the person isn't in", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("ada");
    await p.addGroupMembers("staff", ["cora"]);
    p.signInAs("cora");
    await expect(p.setSharing("roads", { access: "public", groups: [] })).rejects.toThrow("owner or an administrator");
    p.signInAs("pat");
    await expect(p.setSharing("roads", { access: "public", groups: ["staff"] })).rejects.toThrow("groups you belong to");
    await expect(p.setSharing("roads", { access: "org", groups: ["secret"] })).resolves.toMatchObject({ access: "org", groups: ["secret"] });
  });
  it("needs members:view to list members, and hides emails from non-administrators", async () => {
    const p = createMemoryPortal(seed());
    await expect(p.listUsers()).rejects.toThrow("Sign in first");
    p.signInAs("vic");
    const users = await p.listUsers();
    expect(users.map((u) => u.id)).not.toContain("dee");
    expect(users.every((u) => u.email === undefined)).toBe(true);
    p.signInAs("ada");
    expect((await p.listUsers()).find((u) => u.id === "dee")?.email).toBe("dee@example.org");
  });
  it("keeps at least one administrator", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("ada");
    await expect(p.updateUser("ada", { role: "viewer" })).rejects.toThrow("at least one administrator");
    await expect(p.updateUser("ada", { status: "disabled" })).rejects.toThrow("at least one administrator");
    await p.updateUser("pat", { role: "administrator" });
    await expect(p.updateUser("ada", { role: "viewer" })).resolves.toMatchObject({ role: "viewer" });
  });
  it("invites by email once, with a known role", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("pat");
    await expect(p.inviteUser({ email: "new@example.org", role: "viewer" })).rejects.toThrow("doesn't allow");
    p.signInAs("ada");
    await expect(p.inviteUser({ email: "not an email", role: "viewer" })).rejects.toThrow("email address");
    await expect(p.inviteUser({ email: "PAT@example.org", role: "viewer" })).rejects.toThrow("already");
    await expect(p.inviteUser({ email: "new@example.org", role: "wizard" })).rejects.toThrow("roles");
    await expect(p.inviteUser({ email: "new@example.org", role: "viewer" })).resolves.toMatchObject({ status: "invited" });
  });
  it("lets group managers manage, members leave, and nobody remove the owner", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("cora");
    await expect(p.addGroupMembers("secret", ["vic"])).rejects.toThrow("owner and managers");
    p.signInAs("pat");
    await p.setGroupMemberRole("secret", "cora", "manager");
    p.signInAs("cora");
    await p.addGroupMembers("secret", ["vic"]);
    await expect(p.removeGroupMember("secret", "pat")).rejects.toThrow("owner can't");
    p.signInAs("vic");
    await p.leaveGroup("secret");
    expect(await p.getGroup("secret")).toBeNull();
  });
  it("joins open groups only", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("vic");
    await p.joinGroup("staff");
    expect((await p.me())?.groups).toContain("staff");
    await expect(p.joinGroup("public")).rejects.toThrow("invitation");
  });
  it("features only public items and groups, and only for administrators", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("pat");
    await expect(p.setFeatured({ items: ["roads"], groups: [] })).rejects.toThrow("doesn't allow");
    p.signInAs("ada");
    await expect(p.setFeatured({ items: ["budget"], groups: [] })).rejects.toThrow("shared with everyone");
    await expect(p.setFeatured({ items: [], groups: ["staff"] })).rejects.toThrow("everyone can see");
    await expect(p.setFeatured({ items: ["roads", "roads"], groups: ["public"] })).resolves.toEqual({ items: ["roads"], groups: ["public"] });
  });
  it("treats disabled members as signed out", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("dee");
    expect(await p.me()).toBeNull();
  });
  it("cleans up after deleting a group", async () => {
    const p = createMemoryPortal(seed());
    p.signInAs("ada");
    await p.deleteGroup("secret");
    expect((await p.getSharing("parcels"))?.groups).toEqual([]);
    expect((await p.getFeatured()).groups).toEqual(["public"]);
  });
});

describe("http portal", () => {
  function fake(status: number, body?: unknown) {
    const calls: { url: string; method: string; body?: string }[] = [];
    const fetch = async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET", body: init?.body as string | undefined });
      return new Response(body === undefined ? null : typeof body === "string" ? body : JSON.stringify(body), { status });
    };
    return { calls, fetch };
  }
  it("http adapter passes on the layers a web map is waiting for", async () => {
    const fetchFn = (async () =>
      new Response(JSON.stringify({ message: "Share its layers first.", layers: [{ id: "wells", title: "Wells", access: "private" }] }), {
        status: 409,
      })) as typeof fetch;
    const p = createHttpPortal({ baseUrl: "/api/portal", fetch: fetchFn });
    const error = await p.setSharing("map-1", { access: "org", groups: [] }).catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 409, message: "Share its layers first.", layers: [{ id: "wells", title: "Wells", access: "private" }] });
  });

  it("calls the documented routes", async () => {
    const f = fake(200, []);
    const p = createHttpPortal({ baseUrl: "/api/portal/", fetch: f.fetch });
    await p.listUsers({ query: "a b", role: "viewer" });
    await p.listGroups({ member: true });
    await p.listGroups({ member: false });
    await p.setSharing("x/y", { access: "org", groups: ["g"] });
    await p.setGroupMemberRole("g 1", "u", "manager");
    expect(f.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET /api/portal/users?query=a+b&role=viewer",
      "GET /api/portal/groups?member=true",
      "GET /api/portal/groups",
      "PUT /api/portal/items/x%2Fy/sharing",
      "PATCH /api/portal/groups/g%201/members/u",
    ]);
    expect(JSON.parse(f.calls[3]!.body!)).toEqual({ access: "org", groups: ["g"] });
  });
  it("uploads a basemap to the address the server gives, with progress", async () => {
    const f = fake(200, { upload: "https://bucket.example/put?sig=1", url: "/basemaps/city.pmtiles", headers: { "content-type": "application/octet-stream" } });
    const sent: { method: string; url: string; headers: Record<string, string> }[] = [];
    class FakeXhr {
      upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
      onload?: () => void;
      onerror?: () => void;
      status = 200;
      private req = { method: "", url: "", headers: {} as Record<string, string> };
      open(method: string, url: string) {
        this.req.method = method;
        this.req.url = url;
      }
      setRequestHeader(k: string, v: string) {
        this.req.headers[k] = v;
      }
      send() {
        sent.push(this.req);
        this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 });
        this.onload?.();
      }
    }
    const real = globalThis.XMLHttpRequest;
    globalThis.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
    try {
      const p = createHttpPortal({ baseUrl: "/api/portal", fetch: f.fetch, features: ["basemaps"] });
      const progress: number[] = [];
      const url = await p.uploadBasemap!(new File(["x"], "city.pmtiles"), (n) => progress.push(n));
      expect(url).toBe("/basemaps/city.pmtiles");
      expect(`${f.calls[0]!.method} ${f.calls[0]!.url}`).toBe("POST /api/portal/basemaps");
      expect(JSON.parse(f.calls[0]!.body!)).toEqual({ name: "city.pmtiles", size: 1 });
      expect(sent).toEqual([{ method: "PUT", url: "https://bucket.example/put?sig=1", headers: { "content-type": "application/octet-stream" } }]);
      expect(progress).toEqual([0.5]);
      expect(createHttpPortal({ baseUrl: "/api", fetch: f.fetch }).uploadBasemap).toBeUndefined();
    } finally {
      globalThis.XMLHttpRequest = real;
    }
  });
  it("turns 401 on /me and 404 on a group into null", async () => {
    expect(await createHttpPortal({ baseUrl: "/api", fetch: fake(401).fetch }).me()).toBeNull();
    expect(await createHttpPortal({ baseUrl: "/api", fetch: fake(404).fetch }).getGroup("g")).toBeNull();
    expect(await createHttpPortal({ baseUrl: "/api", fetch: fake(403).fetch }).getSharing("i")).toBeNull();
  });
  it("shows the server's message, or a plain one for the status", async () => {
    await expect(
      createHttpPortal({ baseUrl: "/api", fetch: fake(409, { message: "Taken." }).fetch }).createGroup({ title: "x", access: "org", join: "open" }),
    ).rejects.toMatchObject({
      message: "Taken.",
      status: 409,
    });
    await expect(createHttpPortal({ baseUrl: "/api", fetch: fake(502, "<html>").fetch }).roles()).rejects.toThrow("server had a problem");
    const down = createHttpPortal({
      baseUrl: "/api",
      fetch: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    await expect(down.roles()).rejects.toThrow("Couldn't reach the server");
  });
  it("returns nothing for 204", async () => {
    await expect(createHttpPortal({ baseUrl: "/api", fetch: fake(204).fetch }).deleteGroup("g")).resolves.toBeUndefined();
  });
});
