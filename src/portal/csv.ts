// Reading a spreadsheet of people to invite: a small CSV parser, the column guessing, and the per-row checks that
// BulkInviteDialog shows before anything is sent. Plain functions, so a backend or a script can reuse them.
import { english, type Translate } from "../i18n/core";
import { roleWords } from "./privileges";
import type { Invitation, PortalRole, PortalUser } from "./types";

/** The most people one file may list. */
export const MAX_CSV_INVITES = 1000;

/**
 * Split CSV text into rows of cells (RFC 4180): quoted cells may hold the delimiter, quotes ("") and line breaks.
 * Takes a byte-order mark, CRLF, LF or CR line ends, and comma, semicolon or tab delimiters (the first line decides).
 * Rows with nothing but blank cells are dropped.
 */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const delimiter = guessDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let i = 0;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
    cell = "";
  };
  while (i < src.length) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else cell += ch;
      i++;
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      endRow();
      if (ch === "\r" && src[i + 1] === "\n") i++;
    } else cell += ch;
    i++;
  }
  if (cell !== "" || row.length) endRow();
  return rows;
}

function guessDelimiter(text: string): string {
  let line = "";
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    line += quoted ? "" : ch;
  }
  const count = (d: string) => line.split(d).length - 1;
  const best = [",", ";", "\t"].map((d) => [d, count(d)] as const).sort((a, b) => b[1] - a[1])[0]!;
  return best[1] > 0 ? best[0] : ",";
}

/** Quote cells for a CSV file, and defuse ones a spreadsheet would run as a formula. */
export function toCsv(rows: (string | undefined)[][]): string {
  const cell = (v: string | undefined) => {
    let s = v ?? "";
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",;\r\n\t]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Saves text as a CSV file through the browser's download. */
export function downloadCsv(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A file to start from: the header row and an example per role, all at example.org (which is never invited). */
export function inviteTemplateCsv(roles: PortalRole[], t: Translate = english): string {
  const examples = (roles.length ? roles : [{ id: "viewer", title: "Viewer", privileges: [] }]).slice(0, 4);
  const people = ["Alex Rivera", "Sam Lee", "Jordan Patel", "Casey Morgan"];
  return toCsv([
    ["email", "name", "role"],
    ...examples.map((r, i) => [`${people[i]!.split(" ")[0]!.toLowerCase()}@example.org`, people[i], roleWords(r, t).title]),
  ]);
}

export type InviteRowStatus = "ready" | "member" | "invited" | "duplicate" | "error";

/** One person from the file, and whether they will be invited. */
export interface InviteRow {
  /** The spreadsheet row number (the header is row 1). */
  row: number;
  email: string;
  name?: string;
  /** A role id when it matched one, else the text from the file. */
  role: string;
  status: InviteRowStatus;
  /** Why a row won't be invited, fit to show. */
  message?: string;
}

export interface InvitePlan {
  rows: InviteRow[];
  /** What's wrong with the whole file, when nothing in it can be used. */
  problem?: string;
  /** The rows that will be invited, ready to send. */
  invitations: Invitation[];
  counts: Record<InviteRowStatus, number>;
}

export interface PlanInvitesOptions {
  roles: PortalRole[];
  /** The role for rows that leave it blank. */
  defaultRole: string;
  /** Current members and invitations, to skip people already there. */
  existing?: PortalUser[];
  /** Default MAX_CSV_INVITES. */
  maxRows?: number;
  /** The language for the problems it reports. Default English. */
  t?: Translate;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME = 200;
/** Reserved for documentation (RFC 2606): the template's example rows, never real people. */
const EXAMPLE_DOMAIN = /@(?:[^@]+\.)?example\.(?:org|com|net)$/;

const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const HEADERS: Record<string, "email" | "name" | "first" | "last" | "role"> = {
  email: "email",
  emailaddress: "email",
  mail: "email",
  username: "email",
  name: "name",
  fullname: "name",
  displayname: "name",
  firstname: "first",
  givenname: "first",
  lastname: "last",
  surname: "last",
  familyname: "last",
  role: "role",
  userrole: "role",
  memberrole: "role",
};

/** "Ana <ana@x.org>", "mailto:ana@x.org" and stray spaces become ana@x.org. */
function cleanEmail(raw: string): string {
  let s = raw.trim();
  const angle = /<([^<>]+)>\s*$/.exec(s);
  if (angle) s = angle[1]!;
  return s
    .replace(/^mailto:/i, "")
    .trim()
    .toLowerCase();
}

/**
 * Read a CSV of people to invite and check every row: a valid email, a known role (by id or title, any case; blank
 * takes `defaultRole`), not listed twice, and not already a member or invited. The file may have a header row (email,
 * name or first and last name, role, in any order, other columns ignored) or none (email, name, role).
 */
export function planInvites(text: string, { roles, defaultRole, existing = [], maxRows = MAX_CSV_INVITES, t = english }: PlanInvitesOptions): InvitePlan {
  const counts: Record<InviteRowStatus, number> = { ready: 0, member: 0, invited: 0, duplicate: 0, error: 0 };
  const empty = (problem: string): InvitePlan => ({ rows: [], problem, invitations: [], counts });
  const table = parseCsv(text);
  if (!table.length) return empty(t("portal.csv.empty"));

  const head = table[0]!.map((c) => HEADERS[key(c)]);
  const hasHeader = head.includes("email");
  if (!hasHeader && !table[0]!.some((c) => EMAIL_RE.test(cleanEmail(c)))) return empty(t("portal.csv.noEmailColumn"));
  const col = (k: "email" | "name" | "first" | "last" | "role") =>
    hasHeader ? head.indexOf(k) : (({ email: 0, name: 1, role: 2 } as Record<string, number>)[k] ?? -1);
  const at = { email: col("email"), name: col("name"), first: col("first"), last: col("last"), role: col("role") };
  const body = hasHeader ? table.slice(1) : table;
  if (!body.length) return empty(t("portal.csv.headerOnly"));
  if (body.length > maxRows) return empty(t("portal.csv.tooMany", { count: body.length, max: maxRows }));

  const byKey = new Map<string, PortalRole>();
  for (const r of roles) {
    byKey.set(r.id.toLowerCase(), r);
    byKey.set(r.title.toLowerCase(), r);
    // A built-in role also answers to its name in the interface language, as the member list shows it.
    byKey.set(roleWords(r, t).title.toLowerCase(), r);
  }
  const known = new Map(existing.filter((u) => u.email).map((u) => [u.email!.toLowerCase(), u]));
  const seen = new Map<string, number>();
  const roleNames = roles.map((r) => roleWords(r, t).title).join(", ");
  const get = (cells: string[], i: number) => (i >= 0 ? (cells[i] ?? "").trim() : "");

  const rows: InviteRow[] = body.map((cells, i) => {
    const row = i + (hasHeader ? 2 : 1);
    const email = cleanEmail(get(cells, at.email));
    const name = (get(cells, at.name) || [get(cells, at.first), get(cells, at.last)].filter(Boolean).join(" ")).replace(/\s+/g, " ") || undefined;
    const roleText = get(cells, at.role);
    const role = roleText ? byKey.get(roleText.toLowerCase()) : roles.find((r) => r.id === defaultRole);
    const out = (status: InviteRowStatus, message?: string): InviteRow => ({ row, email, name, role: role?.id ?? (roleText || defaultRole), status, message });

    if (!email) return out("error", t("portal.csv.noEmail"));
    if (!EMAIL_RE.test(email) || email.length > 254) return out("error", t("portal.csv.notAnEmail"));
    if (EXAMPLE_DOMAIN.test(email)) return out("error", t("portal.csv.exampleAddress"));
    if (!role) return out("error", roleText ? t("portal.csv.unknownRole", { role: roleText, roles: roleNames }) : t("portal.csv.chooseRole"));
    if (name && name.length > MAX_NAME) return out("error", t("portal.csv.nameTooLong", { max: MAX_NAME }));
    const first = seen.get(email);
    if (first !== undefined) return out("duplicate", t("portal.csv.alsoOnRow", { row: first }));
    seen.set(email, row);
    const member = known.get(email);
    if (member)
      return out(
        member.status === "invited" ? "invited" : "member",
        member.status === "invited" ? t("portal.csv.alreadyInvited") : t("portal.csv.alreadyMember"),
      );
    return out("ready");
  });
  for (const r of rows) counts[r.status]++;
  const invitations = rows.filter((r) => r.status === "ready").map((r) => ({ email: r.email, ...(r.name && { name: r.name }), role: r.role }));
  return { rows, invitations, counts };
}
