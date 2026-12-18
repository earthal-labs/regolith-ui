import { describe, expect, it } from "vitest";
import { translate, type Translate } from "../i18n/core";
import type { MessageValues } from "../i18n/format";
import type { MessageKey } from "../i18n/messages";
import de from "../i18n/packs/de";
import { inviteTemplateCsv, parseCsv, planInvites, toCsv } from "./csv";
import { createPortalEngine, emptyPortalState } from "./engine";
import { BUILT_IN_ROLES } from "./privileges";
import type { PortalUser } from "./types";

describe("parseCsv", () => {
  it("reads quotes, escaped quotes, line breaks in cells, CRLF and a byte-order mark", () => {
    const text = '﻿email,name\r\n"a@x.org","Lee, Sam"\r\nb@x.org,"Say ""hi""\nthere"\r\n\r\n,\r\n';
    expect(parseCsv(text)).toEqual([
      ["email", "name"],
      ["a@x.org", "Lee, Sam"],
      ["b@x.org", 'Say "hi"\nthere'],
    ]);
  });

  it("guesses semicolon and tab delimiters from the first line", () => {
    expect(parseCsv("email;name\na@x.org;Ann")).toEqual([
      ["email", "name"],
      ["a@x.org", "Ann"],
    ]);
    expect(parseCsv("email\tname\na@x.org\tAnn, Jr")).toEqual([
      ["email", "name"],
      ["a@x.org", "Ann, Jr"],
    ]);
  });

  it("round-trips through toCsv, and defuses spreadsheet formulas", () => {
    const rows = [
      ["a,b", 'q"q', "line\nbreak"],
      ["=SUM(A1)", "+1", "@x"],
    ];
    expect(parseCsv(toCsv(rows))).toEqual([rows[0], ["'=SUM(A1)", "'+1", "'@x"]]);
  });
});

const existing: PortalUser[] = [
  { id: "a", email: "ada@x.org", role: "administrator", status: "active" },
  { id: "b", email: "ben@x.org", role: "viewer", status: "invited" },
  { id: "c", email: "cal@x.org", role: "viewer", status: "disabled" },
];

describe("planInvites", () => {
  const plan = (text: string, defaultRole = "viewer") => planInvites(text, { roles: BUILT_IN_ROLES, defaultRole, existing });

  it("checks every row and keeps only the ones to invite", () => {
    const p = plan(
      [
        "Email Address,First Name,Last Name,Role,Team",
        "New@X.org,New,Person,publisher,GIS",
        "ADA@x.org,Ada,,,",
        "ben@x.org,,,,",
        "cal@x.org,,,,",
        "new@x.org,,,viewer,",
        "nope,,,,",
        "dee@x.org,,,Wizard,",
        "eve@example.org,Eve,,Viewer,",
        "Fay Ray <fay@x.org>,,,Contributor,",
        ",,,,",
        "mailto:gus@x.org,,,,",
      ].join("\n"),
    );
    expect(p.problem).toBeUndefined();
    expect(p.rows.map((r) => [r.row, r.status])).toEqual([
      [2, "ready"],
      [3, "member"],
      [4, "invited"],
      [5, "member"],
      [6, "duplicate"],
      [7, "error"],
      [8, "error"],
      [9, "error"],
      [10, "ready"],
      [11, "ready"],
    ]);
    expect(p.rows[4]!.message).toBe("Also on row 2");
    expect(p.rows[6]!.message).toMatch(/Unknown role “Wizard”/);
    expect(p.rows[7]!.message).toMatch(/Example address/);
    expect(p.invitations).toEqual([
      { email: "new@x.org", name: "New Person", role: "publisher" },
      { email: "fay@x.org", role: "contributor" },
      { email: "gus@x.org", role: "viewer" },
    ]);
    expect(p.counts).toEqual({ ready: 3, member: 2, invited: 1, duplicate: 1, error: 3 });
  });

  it("takes a file without a header as email, name, role", () => {
    const p = plan("zed@x.org,Zed,Administrator\nyan@x.org");
    expect(p.invitations).toEqual([
      { email: "zed@x.org", name: "Zed", role: "administrator" },
      { email: "yan@x.org", role: "viewer" },
    ]);
    expect(p.rows[0]!.row).toBe(1);
  });

  it("explains a file it can't use", () => {
    expect(plan("").problem).toMatch(/empty/);
    expect(plan("name,role\nAnn,viewer").problem).toMatch(/No email column/);
    expect(plan("email,name\n").problem).toMatch(/nobody under it/);
    expect(planInvites("email\n" + "p@x.org\n".repeat(5), { roles: BUILT_IN_ROLES, defaultRole: "viewer", maxRows: 4 }).problem).toMatch(/at most 4/);
  });

  it("takes a built-in role by its name in the interface language, and names roles that way", () => {
    const t: Translate = Object.assign((key: MessageKey, values?: MessageValues) => translate(key, values, de, "de"), { locale: "de" });
    const p = planInvites("email,role\nann@x.org,Betrachter\nbo@x.org,Publisher\ncy@x.org,Chef", { roles: BUILT_IN_ROLES, defaultRole: "viewer", t });
    expect(p.rows.map((r) => [r.role, r.status])).toEqual([
      ["viewer", "ready"],
      ["publisher", "ready"],
      ["Chef", "error"],
    ]);
    expect(p.rows[2]!.message).toContain("Betrachter");
    expect(inviteTemplateCsv(BUILT_IN_ROLES, t)).toContain("Betrachter");
  });

  it("makes a template whose example rows are never invited", () => {
    const t = inviteTemplateCsv(BUILT_IN_ROLES);
    expect(t.split("\r\n")[0]).toBe("email,name,role");
    const p = plan(t);
    expect(p.invitations).toEqual([]);
    expect(p.rows.every((r) => r.status === "error")).toBe(true);
  });
});

describe("engine.inviteUsers", () => {
  const state = () => {
    const s = emptyPortalState();
    s.users = [{ id: "ada", email: "ada@x.org", role: "administrator", status: "active" }];
    return s;
  };

  it("invites each valid person and reports each refusal, in order", async () => {
    let n = 0;
    const e = createPortalEngine(state(), { userId: "ada", newId: () => `u${++n}` });
    const out = await e.inviteUsers([
      { email: "a@x.org", role: "viewer" },
      { email: "ada@x.org", role: "viewer" },
      { email: "bad", role: "viewer" },
      { email: "b@x.org", role: "nope" },
      { email: "A@x.org", role: "viewer" },
      { email: " c@x.org ", name: "  Cy   Young ", role: "publisher" },
    ]);
    expect(out.map((o) => (o.ok ? "ok" : (o.status ?? 400)))).toEqual(["ok", 409, 400, 400, 409, "ok"]);
    expect(e.toState().users.map((u) => [u.email, u.name, u.status])).toEqual([
      ["ada@x.org", undefined, "active"],
      ["a@x.org", undefined, "invited"],
      ["c@x.org", "Cy Young", "invited"],
    ]);
    expect(e.changed()).toBe(true);
  });

  it("needs members:manage and refuses oversized lists whole", async () => {
    const s = state();
    s.users.push({ id: "vic", email: "vic@x.org", role: "viewer", status: "active" });
    await expect(createPortalEngine(s, { userId: "vic" }).inviteUsers([{ email: "a@x.org", role: "viewer" }])).rejects.toThrow(/invite members/);
    const big = Array.from({ length: 101 }, (_, i) => ({ email: `p${i}@x.org`, role: "viewer" }));
    const e = createPortalEngine(s, { userId: "ada" });
    await expect(e.inviteUsers(big)).rejects.toThrow(/at most 100/);
    expect(e.toState().users).toHaveLength(2);
  });
});
