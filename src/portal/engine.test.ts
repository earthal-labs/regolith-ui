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

describe("item owners", () => {
  it("tells anyone who owns a visible item, and lets only administrators hand it to an active member", async () => {
    const reader = createPortalEngine(org(), { userId: null });
    expect(await reader.getItemOwner!("b")).toEqual({ id: "pub" });
    expect(await reader.getItemOwner!("a")).toBeNull();
    expect(await reader.getItemOwner!("unlisted")).toBeNull();
    await expect(createPortalEngine(org(), { userId: "pub" }).setItemOwner!("b", "admin")).rejects.toMatchObject({ status: 403 });
    const e = createPortalEngine(org(), { userId: "admin", now: at });
    await expect(e.setItemOwner!("b", "inv")).rejects.toThrow("Choose an active member.");
    await expect(e.setItemOwner!("b", "nobody")).rejects.toThrow("Choose an active member.");
    // An item with no record (public by default) gets one, still public; an existing record keeps its sharing.
    expect(await e.setItemOwner!("unlisted", "admin")).toMatchObject({ owner: "admin", access: "public", groups: [] });
    expect(await e.setItemOwner!("a", "admin")).toMatchObject({ owner: "admin", access: "private", groups: ["team"] });
    expect(e.toState().items.a).toMatchObject({ owner: "admin", access: "private", groups: ["team"] });
    expect((await e.listActivity()).map((x) => x.action)).toContain("item.owner");
    // Everyone's owners at once, only for items the caller may see.
    expect(await reader.listItemOwners!()).toEqual({ b: { id: "pub" } });
    expect(Object.keys(await e.listItemOwners!()).sort()).toEqual(["a", "b", "unlisted"]);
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

describe("organization settings, roles and activity (v0.37)", () => {
  it("keeps settings for administrators only, checked", async () => {
    const e = createPortalEngine(org(), { userId: "admin", now: at });
    await expect(e.setSettings({ joinDomains: ["not a domain"] })).rejects.toThrow(/email domain/);
    const saved = await e.setSettings({
      joinDomains: ["@Example.GOV", "example.gov"],
      defaultRole: "publisher",
      defaultAccess: "org",
      defaultLicense: "CC0-1.0",
    });
    expect(saved).toEqual({ joinDomains: ["example.gov"], defaultRole: "publisher", defaultAccess: "org", defaultLicense: "CC0-1.0" });
    await expect(e.setSettings({ joinDomains: ["example.gov"], defaultRole: "administrator" })).rejects.toThrow(/administrators/);
    const accepted = await e.setSettings({ acceptedFindings: ["PTL-PRO-002", "PTL-PRO-002", "<b>", 7 as unknown as string] });
    expect(accepted.acceptedFindings).toEqual(["PTL-PRO-002"]);
    const viewer = createPortalEngine(e.toState(), { userId: "viewer" });
    await expect(viewer.getSettings()).rejects.toMatchObject({ status: 403 });
  });

  it("lets people from an allowed domain join with the default role, never as administrators", () => {
    const state = org();
    state.settings = { joinDomains: ["city.gov"], defaultRole: "contributor" };
    const claims = { sub: "s1", email: "Ann@City.gov", emailVerified: true, name: "Ann" };
    const joined = claimMembership(state, claims, { now: at });
    expect(joined.user).toMatchObject({ id: "s1", role: "contributor", status: "active", email: "ann@city.gov" });
    expect(joined.state.activity?.at(-1)).toMatchObject({ action: "member.join", target: { id: "s1" } });
    expect(claimMembership(state, { ...claims, emailVerified: false }).user).toBeNull();
    expect(claimMembership(state, { ...claims, email: "ann@other.gov" }).user).toBeNull();
    state.settings.defaultRole = "administrator";
    expect(claimMembership(state, claims).user).toBeNull();
  });

  it("starts invitations and new items at the organization's defaults", async () => {
    const state = org();
    state.settings = { defaultRole: "contributor", defaultAccess: "public" };
    const admin = createPortalEngine(state, { userId: "admin", newId: () => "n1" });
    expect((await admin.inviteUser({ email: "x@example.org", role: "" })).role).toBe("contributor");
    expect((await admin.addItem("new")).access).toBe("public");
    // A contributor may not share publicly, so their new item starts private.
    const s2 = admin.toState();
    s2.users.push({ id: "c", role: "contributor", status: "active" });
    s2.roles.find((r) => r.id === "contributor")!.privileges.push("content:create");
    expect((await createPortalEngine(s2, { userId: "c" }).addItem("c1")).access).toBe("private");
  });

  it("makes, changes and deletes custom roles, never the built-in ones", async () => {
    const e = createPortalEngine(org(), { userId: "admin", now: at });
    const role = await e.saveRole({ id: "", title: "Data steward", privileges: ["content:create", "content:edit-any", "made:up"] });
    expect(role).toEqual({ id: "data-steward", title: "Data steward", privileges: ["content:create", "content:edit-any"] });
    await expect(e.saveRole({ id: "", title: "data steward", privileges: [] })).rejects.toMatchObject({ status: 409 });
    await expect(e.saveRole({ id: "viewer", title: "Viewer", privileges: [] })).rejects.toMatchObject({ status: 409 });
    expect((await e.saveRole({ ...role, title: "Steward" })).title).toBe("Steward");
    await e.updateUser("pub", { role: "data-steward" });
    await expect(e.deleteRole("data-steward")).rejects.toThrow(/1 member has this role/);
    await e.updateUser("pub", { role: "publisher" });
    await e.deleteRole("data-steward");
    await expect(e.deleteRole("administrator")).rejects.toMatchObject({ status: 409 });
    expect((await e.roles()).map((r) => r.id)).toEqual(["viewer", "contributor", "publisher", "administrator"]);
  });

  it("never lets someone give, change or remove a role that holds more than theirs", async () => {
    const admin = createPortalEngine(org(), { userId: "admin", now: at });
    await admin.saveRole({ id: "", title: "Member manager", privileges: ["groups:join", "members:view", "members:manage"] });
    await admin.updateUser("pub", { role: "member-manager" });
    const e = createPortalEngine(admin.toState(), { userId: "pub", newId: () => "x", now: at });
    await expect(e.updateUser("pub", { role: "administrator" })).rejects.toMatchObject({ status: 403 });
    await expect(e.updateUser("viewer", { role: "administrator" })).rejects.toMatchObject({ status: 403 });
    await expect(e.updateUser("viewer", { role: "publisher" })).rejects.toMatchObject({ status: 403 });
    await expect(e.inviteUser({ email: "z@example.org", role: "administrator" })).rejects.toMatchObject({ status: 403 });
    expect((await e.inviteUsers([{ email: "y@example.org", role: "administrator" }]))[0]).toMatchObject({ ok: false, status: 403 });
    await expect(e.updateUser("admin", { status: "disabled" })).rejects.toMatchObject({ status: 403 });
    await expect(e.removeUser("admin")).rejects.toMatchObject({ status: 403 });
    // Within their own privileges, they still manage members.
    expect((await e.inviteUser({ email: "z@example.org", role: "viewer" })).role).toBe("viewer");
    expect((await e.updateUser("viewer", { status: "disabled" })).status).toBe("disabled");
  });

  it("logs what happened, newest first, for administrators, and keeps at most MAX_ACTIVITY", async () => {
    const e = createPortalEngine(org(), { userId: "admin", newId: () => "g1", now: at });
    await e.inviteUser({ email: "z@example.org", role: "viewer" });
    await e.updateUser("pub", { role: "contributor" });
    await e.createGroup({ title: "Parks", access: "org", join: "open" });
    e.record("item.restore", { id: "b", name: "Parks", kind: "item" }, "1.0.0");
    const log = await e.listActivity();
    expect(log.map((a) => a.action)).toEqual(["item.restore", "group.create", "member.role", "member.invite"]);
    expect(log[2]).toMatchObject({ actor: { id: "admin", name: "admin@example.org" }, target: { id: "pub" }, detail: "Contributor" });
    const state = e.toState();
    state.activity = Array.from({ length: 300 }, (_, i) => ({ at: at(), action: "x", detail: String(i) }));
    const e2 = createPortalEngine(state, { userId: "admin", now: at });
    e2.record("item.delete");
    const all = await e2.listActivity();
    expect(all).toHaveLength(300);
    expect(all[0]!.action).toBe("item.delete");
    await expect(createPortalEngine(state, { userId: "pub" }).listActivity()).rejects.toMatchObject({ status: 403 });
  });

  it("keeps the profile, map defaults and footer on the site, checked and public", async () => {
    const e = createPortalEngine(org(), { userId: "admin" });
    await expect(e.setFeatured({ items: [], groups: [], footer: [{ label: "Terms", href: "javascript:alert(1)" }] })).rejects.toThrow(/https/);
    await expect(e.setFeatured({ items: [], groups: [], map: { bbox: [10, 50, 0, 40] } })).rejects.toThrow(/valid box/);
    await e.setFeatured({
      items: [],
      groups: [],
      profile: { name: "City", email: "Data@City.gov", url: "https://city.gov" },
      map: { basemap: "dark", units: "imperial", bbox: [-98, 30, -97, 31] },
      footer: [{ label: "Privacy", href: "/privacy" }],
    });
    const seen = await createPortalEngine(e.toState(), { userId: null }).getFeatured();
    expect(seen.profile).toEqual({ name: "City", email: "data@city.gov", url: "https://city.gov" });
    expect(seen.map).toEqual({ basemap: "dark", units: "imperial", bbox: [-98, 30, -97, 31] });
    expect(seen.footer).toEqual([{ label: "Privacy", href: "/privacy" }]);
    // Left out of a save, they stay.
    await e.setFeatured({ items: [], groups: [] });
    expect((await e.getFeatured()).footer).toHaveLength(1);
  });
});
