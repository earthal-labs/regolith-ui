import { describe, expect, it } from "vitest";
import { claimMembership, createPortalEngine, emptyPortalState, type PortalState } from "./engine";
import { seedPortalState } from "./memory";

const at = () => "2026-01-01T00:00:00.000Z";

function org(): PortalState {
  return seedPortalState({
    users: [
      { id: "admin", email: "admin@example.org", role: "administrator", status: "active" },
      { id: "pub", email: "pub@example.org", role: "publisher", status: "active" },
      { id: "viewer", role: "viewer", status: "active" },
      { id: "inv", email: "new@example.org", role: "publisher", status: "invited" },
    ],
    groups: [{ id: "team", title: "Team", owner: "inv", access: "private", join: "invite" }],
    items: { a: { owner: "inv", access: "private", groups: ["team"] }, b: { owner: "pub", access: "public", groups: [] } },
    featured: { items: ["b"], groups: [] },
  });
}

describe("createPortalEngine", () => {
  it("never changes the state it was given, and keeps only successful calls", async () => {
    const input = org();
    const snapshot = JSON.stringify(input);
    const e = createPortalEngine(input, { userId: "admin", newId: () => "x", now: at });
    await e.inviteUser({ email: "z@example.org", role: "viewer" });
    await expect(e.removeUser("admin")).rejects.toMatchObject({ status: 409 });
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(e.changed()).toBe(true);
    expect(e.toState().users.map((u) => u.id)).toEqual(["admin", "pub", "viewer", "inv", "x"]);
  });

  it("rolls back a call that fails half way", async () => {
    const e = createPortalEngine(org(), { userId: "admin" });
    await expect(e.addGroupMembers("team", ["pub", "nobody"])).rejects.toMatchObject({ status: 404 });
    expect(e.toState().members.team!.map((m) => m.userId)).toEqual(["inv"]);
    expect(e.changed()).toBe(false);
  });

  it("reads change nothing", async () => {
    const e = createPortalEngine(org(), { userId: "viewer" });
    await e.listGroups();
    await e.getFeatured();
    expect(e.changed()).toBe(false);
  });

  it("works from an empty state", async () => {
    const e = createPortalEngine(emptyPortalState(), { userId: null });
    expect(await e.me()).toBeNull();
    expect(await e.listGroups()).toEqual([]);
    expect(await e.getFeatured()).toEqual({ items: [], groups: [] });
    expect((await e.roles()).map((r) => r.id)).toContain("administrator");
  });

  it("adds items owned by the signed-in person, private by default", async () => {
    const e = createPortalEngine(org(), { userId: "pub" });
    expect(await e.addItem("c")).toEqual({ owner: "pub", access: "private", groups: [] });
    await expect(e.addItem("c")).rejects.toMatchObject({ status: 409 });
    await expect(e.addItem("d", { access: "org", groups: ["team"] })).rejects.toMatchObject({ status: 404 });
    expect(await e.myItems()).toEqual(["b", "c"]);
    const v = createPortalEngine(e.toState(), { userId: "viewer" });
    await expect(v.addItem("e")).rejects.toMatchObject({ status: 403 });
  });

  it("removing or narrowing an item takes it off the home page", async () => {
    const e = createPortalEngine(org(), { userId: "pub" });
    await e.setSharing("b", { access: "org", groups: [] });
    expect(e.toState().featured.items).toEqual([]);
    const f = createPortalEngine(org(), { userId: "admin" });
    await f.removeItem("b");
    expect(f.toState().items.b).toBeUndefined();
    expect(f.toState().featured.items).toEqual([]);
  });

  it("ignores fields a caller may not set", async () => {
    const e = createPortalEngine(org(), { userId: "admin", newId: () => "g1" });
    const g = await e.createGroup({ title: "Ops", access: "org", join: "open", ...({ owner: "pub", id: "evil" } as object) });
    expect(g).toMatchObject({ id: "g1", owner: "admin" });
    const u = await e.updateUser("viewer", { role: "publisher", ...({ id: "admin", email: "x@y.z" } as object) });
    expect(u).toMatchObject({ id: "viewer", role: "publisher" });
    expect(u.email).toBeUndefined();
  });
});

describe("deleteAccount", () => {
  it("lets a member leave, but not while they own things or are the last administrator", async () => {
    const s = org();
    await expect(createPortalEngine(s, { userId: "admin" }).deleteAccount()).rejects.toMatchObject({ status: 409 });
    await expect(createPortalEngine(s, { userId: "pub" }).deleteAccount()).rejects.toThrow(/You own 1 item\./);
    const e = createPortalEngine(s, { userId: "viewer" });
    await e.deleteAccount();
    expect(e.toState().users.map((u) => u.id)).not.toContain("viewer");
    await expect(createPortalEngine(e.toState(), { userId: "viewer" }).deleteAccount()).rejects.toMatchObject({ status: 401 });
  });
});

describe("claimMembership", () => {
  it("signs a known member in without a write", () => {
    const r = claimMembership(org(), { sub: "pub", email: "pub@example.org", emailVerified: true });
    expect(r.user?.id).toBe("pub");
    expect(r.changed).toBe(false);
  });

  it("fills a missing name and picture once", () => {
    const r = claimMembership(org(), { sub: "viewer", name: "Vi", imageUrl: "https://example.org/v.png" });
    expect(r.changed).toBe(true);
    expect(r.user).toMatchObject({ name: "Vi", imageUrl: "https://example.org/v.png" });
    expect(claimMembership(r.state, { sub: "viewer", name: "Other" }).changed).toBe(false);
  });

  it("records each new sign-in as the member's last sign-in, once per sign-in", () => {
    const first = claimMembership(org(), { sub: "pub", signedInAt: "2026-12-10T14:00:00Z" });
    expect(first.changed).toBe(true);
    expect(first.user?.lastSeen).toBe("2026-12-10T14:00:00.000Z");
    // The same sign-in (a refreshed token keeps its auth_time) writes nothing; an older or broken time never wins.
    expect(claimMembership(first.state, { sub: "pub", signedInAt: "2026-12-10T14:00:00Z" }).changed).toBe(false);
    expect(claimMembership(first.state, { sub: "pub", signedInAt: "2026-12-01T00:00:00Z" }).changed).toBe(false);
    expect(claimMembership(first.state, { sub: "pub", signedInAt: "not a date" }).changed).toBe(false);
    const next = claimMembership(first.state, { sub: "pub", signedInAt: "2026-12-11T09:30:00Z" });
    expect(next.user?.lastSeen).toBe("2026-12-11T09:30:00.000Z");
  });

  it("turns down a disabled member", () => {
    const s = org();
    s.users[1]!.status = "disabled";
    expect(claimMembership(s, { sub: "pub" })).toMatchObject({ user: null, changed: false });
  });

  it("activates an invitation by verified email and moves every reference to the new id", () => {
    const r = claimMembership(org(), { sub: "oidc|42", email: "New@Example.org", emailVerified: true, name: "Nia" });
    expect(r.user).toMatchObject({ id: "oidc|42", status: "active", name: "Nia" });
    expect(r.state.users.some((u) => u.id === "inv")).toBe(false);
    expect(r.state.groups[0]!.owner).toBe("oidc|42");
    expect(r.state.members.team).toEqual([{ userId: "oidc|42", role: "owner" }]);
    expect(r.state.items.a!.owner).toBe("oidc|42");
  });

  it("never trusts an unverified email", () => {
    expect(claimMembership(org(), { sub: "s", email: "new@example.org", emailVerified: false }).user).toBeNull();
    expect(claimMembership(emptyPortalState(), { sub: "s", email: "a@x.org", emailVerified: false, adminEmail: "a@x.org" }).user).toBeNull();
  });

  it("makes the first administrator from the admin email, only while there is none", () => {
    const r = claimMembership(emptyPortalState(), { sub: "s1", email: "A@x.org", emailVerified: true, adminEmail: "a@x.org " }, { now: at });
    expect(r).toMatchObject({ changed: true, user: { id: "s1", role: "administrator", status: "active", email: "a@x.org", created: at() } });
    // A second account with the same email can't become another administrator.
    expect(claimMembership(r.state, { sub: "s2", email: "a@x.org", emailVerified: true, adminEmail: "a@x.org" }).user).toBeNull();
    // Strangers stay out.
    expect(claimMembership(r.state, { sub: "s3", email: "b@x.org", emailVerified: true, adminEmail: "a@x.org" }).user).toBeNull();
  });

  it("lets the admin email back in when every administrator was disabled", () => {
    const s = org();
    s.users[0]!.status = "disabled";
    const r = claimMembership(s, { sub: "fresh", email: "boss@example.org", emailVerified: true, adminEmail: "boss@example.org" });
    expect(r.user?.role).toBe("administrator");
  });

  it("does not change its input", () => {
    const input = org();
    const snapshot = JSON.stringify(input);
    claimMembership(input, { sub: "oidc|42", email: "new@example.org", emailVerified: true });
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
