import { Download } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Notice } from "../layout/feedback";
import { FileDrop } from "../ui/FileDrop";
import { ProgressBar } from "../ui/ProgressBar";
import { Dialog } from "../ui/Dialog";
import { CapIcon } from "../ui/CapIcon";
import { inviteTemplateCsv, planInvites, toCsv, type InvitePlan, type InviteRow } from "./csv";
import { RoleSelect } from "./members";
import { usePortal } from "./PortalContext";
import { rolesWithin } from "./privileges";
import { PortalError, type Invitation, type InviteOutcome, type PortalAdapter, type PortalUser } from "./types";

export interface BulkInviteDialogProps {
  open: boolean;
  onClose: () => void;
  /** After sending, with what became of each invitation. */
  onInvited?: (outcomes: InviteOutcome[]) => void;
  /** Shown at the top while a file is being chosen (InviteMembersDialog's one/many switch). */
  lead?: ReactNode;
  /** The dialog's heading. Default "Invite members from a file". */
  heading?: string;
}

/** Invitations per request: small enough for a backend to create each sign-in within a short request. */
const BATCH = 50;
const MAX_FILE = 1024 * 1024;

type Step =
  | { at: "choose" }
  | { at: "review"; plan: InvitePlan; fileName: string }
  | { at: "sending"; done: number; total: number }
  | { at: "done"; outcomes: Outcome[] };
/** An outcome with the row it came from (for the download of rows to fix). */
type Outcome = InviteOutcome & { row?: InviteRow };

/** Send invitations in batches through inviteUsers, or one by one through inviteUser when the backend has no bulk call. */
export async function sendInvitations(
  adapter: PortalAdapter,
  list: Invitation[],
  onProgress?: (done: number) => void,
  batch = BATCH,
): Promise<InviteOutcome[]> {
  const out: InviteOutcome[] = [];
  for (let i = 0; i < list.length; i += batch) {
    const part = list.slice(i, i + batch);
    try {
      if (adapter.inviteUsers) out.push(...(await adapter.inviteUsers(part)));
      else
        for (const inv of part) {
          try {
            out.push({ email: inv.email, ok: true, user: await adapter.inviteUser(inv) });
          } catch (e) {
            if (!(e instanceof PortalError) || !e.status || e.status >= 500 || e.status === 401 || e.status === 403) throw e;
            out.push({ email: inv.email, ok: false, message: e.message, status: e.status });
          }
        }
    } catch (e) {
      // The request itself failed (offline, signed out, server error): nothing after it is sent.
      const message = e instanceof Error ? e.message : String(e);
      const sent = new Set(out.map((o) => o.email));
      for (const inv of list.slice(i)) if (!sent.has(inv.email)) out.push({ email: inv.email, ok: false, message: `Not sent: ${message}` });
      onProgress?.(list.length);
      return out;
    }
    onProgress?.(Math.min(list.length, i + batch));
  }
  return out;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const STATUS: Record<InviteRow["status"], string> = {
  ready: "Ready",
  member: "Skipped",
  invited: "Skipped",
  duplicate: "Skipped",
  error: "Needs fixing",
};

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/**
 * Invite many people from a CSV file: download a template, choose a file, check every row before anything is sent
 * (bad emails, unknown roles, people listed twice, people already in the organization), then send and see what
 * happened to each. Rows that weren't invited can be downloaded to fix and upload again.
 */
export function BulkInviteDialog({ open, onClose, onInvited, lead, heading = "Invite members from a file" }: BulkInviteDialogProps): ReactElement {
  const { adapter, self, roles, changed } = usePortal();
  const giveable = useMemo(() => rolesWithin(roles, self), [roles, self]);
  const [files, setFiles] = useState<File[]>([]);
  const [role, setRole] = useState("viewer");
  const [step, setStep] = useState<Step>({ at: "choose" });
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<PortalUser[] | null>(null);
  const reading = useRef(0);
  // Closing ends a run: a send still going from it finishes quietly.
  const runId = useRef(0);
  const summaryId = useId();

  // Start afresh each time it opens (and only then: the roles list may be a new array on any render).
  const [shownOpen, setShownOpen] = useState(false);
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open) {
      setFiles([]);
      setError(null);
      setStep({ at: "choose" });
      setExisting(null);
      setRole(roles.find((r) => r.id === "viewer")?.id ?? roles[0]?.id ?? "viewer");
    }
  }

  useEffect(() => {
    if (!open) return;
    let live = true;
    // Who is already here, to mark them before sending. Without it the backend still refuses them, row by row.
    adapter.listUsers().then(
      (u) => live && setExisting(u),
      () => live && setExisting([]),
    );
    return () => {
      live = false;
    };
  }, [open, adapter]);

  const read = async (file: File, defaultRole: string) => {
    const ticket = ++reading.current;
    setError(null);
    try {
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      if (head[0] === 0x50 && head[1] === 0x4b)
        throw new Error(`${file.name} is a spreadsheet workbook. Save it as CSV (comma separated) and choose that file.`);
      const text = await file.text();
      if (text.includes("\u0000")) throw new Error(`${file.name} isn't a text file. Save the list as CSV and choose that file.`);
      const plan = planInvites(text, { roles, defaultRole, existing: existing ?? [] });
      if (ticket !== reading.current) return;
      if (plan.problem) throw new Error(plan.problem);
      setStep({ at: "review", plan, fileName: file.name });
    } catch (e) {
      if (ticket === reading.current) setError(e instanceof Error ? e.message : String(e));
    }
  };

  const send = async (plan: InvitePlan) => {
    const total = plan.invitations.length;
    const id = runId.current;
    setStep({ at: "sending", done: 0, total });
    const results = await sendInvitations(adapter, plan.invitations, (done) => id === runId.current && setStep({ at: "sending", done, total }));
    const rowOf = new Map(plan.rows.map((r) => [r.email, r]));
    const outcomes: Outcome[] = [
      ...results.map((o) => ({ ...o, row: rowOf.get(o.email) })),
      // Rows the file check stopped: they belong in the "to fix" download too.
      ...plan.rows.filter((r) => r.status === "error").map((r): Outcome => ({ email: r.email, ok: false, message: r.message ?? "Needs fixing", row: r })),
    ];
    if (results.some((o) => o.ok)) changed();
    onInvited?.(results);
    if (id === runId.current) setStep({ at: "done", outcomes });
  };

  const titleOf = (id: string) => roles.find((r) => r.id === id)?.title ?? id;
  const close = () => {
    runId.current++;
    onClose();
  };

  let body: ReactElement;
  let footer: ReactElement;
  if (step.at === "choose") {
    body = (
      <div className="rgl-form">
        <p className="rgl-bulkinvite__intro">
          One person per row with an email, and optionally a name and a role.{" "}
          <button type="button" className="rgl-linkbutton" onClick={() => download("invite-members.csv", inviteTemplateCsv(roles))}>
            <CapIcon>
              <Download size={14} aria-hidden="true" />
            </CapIcon>
            Download a template
          </button>
        </p>
        <FileDrop
          files={files}
          multiple={false}
          accept=".csv,.txt,text/csv,text/plain"
          maxSize={MAX_FILE}
          listLabel="Chosen file"
          hint="A CSV file, up to 1,000 people"
          onChange={(f) => {
            setFiles(f);
            setError(null);
          }}
        />
        <RoleSelect label="Role for rows without one" roles={giveable} value={role} onChange={setRole} />
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    );
    footer = (
      <>
        <button type="button" className="rgl-button" onClick={close}>
          Cancel
        </button>
        <button type="button" className="rgl-button rgl-button--primary" disabled={!files[0] || !!error} onClick={() => files[0] && void read(files[0], role)}>
          Review
        </button>
      </>
    );
  } else if (step.at === "review") {
    const { plan } = step;
    const c = plan.counts;
    const skipped = c.member + c.invited + c.duplicate;
    // Rows that need attention first; the row number keeps the file's order findable.
    const rows = [...plan.rows].sort((a, b) => order(a) - order(b) || a.row - b.row);
    body = (
      <div className="rgl-bulkinvite">
        <ul className="rgl-bulkinvite__summary" id={summaryId} aria-label={`Checked ${step.fileName}`}>
          <li>
            <strong>{c.ready.toLocaleString()}</strong> to invite
          </li>
          {skipped ? (
            <li>
              <strong>{skipped.toLocaleString()}</strong> already in or listed twice
            </li>
          ) : null}
          {c.error ? (
            <li className="rgl-bulkinvite__summary--error">
              <strong>{c.error.toLocaleString()}</strong> to fix
            </li>
          ) : null}
        </ul>
        {c.error ? (
          <Notice kind="warning" announce={false}>
            Rows to fix are left out. Invite the rest now and download them afterwards, or fix the file and choose it again.
          </Notice>
        ) : null}
        <div className="rgl-bulkinvite__scroll" tabIndex={0} role="region" aria-labelledby={summaryId}>
          <table className="rgl-orgmembers__table rgl-bulkinvite__table">
            <thead>
              <tr>
                <th scope="col">Row</th>
                <th scope="col">Email</th>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.row} className={`rgl-bulkinvite__row--${r.status}`}>
                  <td className="rgl-bulkinvite__num">{r.row}</td>
                  <th scope="row" className="rgl-bulkinvite__email">
                    {r.email || "—"}
                  </th>
                  <td>{r.name ?? ""}</td>
                  <td>{titleOf(r.role)}</td>
                  <td className="rgl-bulkinvite__status">
                    <span className="rgl-bulkinvite__state">{STATUS[r.status]}</span>
                    {r.message ? <span className="rgl-bulkinvite__why">{r.message}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
    footer = (
      <>
        <button
          type="button"
          className="rgl-button"
          onClick={() => {
            setFiles([]);
            setStep({ at: "choose" });
          }}
        >
          Choose another file
        </button>
        <button type="button" className="rgl-button rgl-button--primary" disabled={!c.ready} onClick={() => void send(plan)}>
          {c.ready ? `Invite ${plural(c.ready, "person", "people")}` : "Nobody to invite"}
        </button>
      </>
    );
  } else if (step.at === "sending") {
    body = (
      <div className="rgl-bulkinvite">
        <ProgressBar
          label="Sending invitations"
          value={step.total ? step.done / step.total : undefined}
          text={`${step.done.toLocaleString()} of ${step.total.toLocaleString()}`}
        />
        <p className="rgl-muted">Closing this doesn't stop it: the rest are still sent.</p>
      </div>
    );
    footer = (
      <button type="button" className="rgl-button" onClick={close}>
        Close
      </button>
    );
  } else {
    const ok = step.outcomes.filter((o) => o.ok).length;
    const failed = step.outcomes.filter((o): o is Extract<Outcome, { ok: false }> => !o.ok);
    body = (
      <div className="rgl-bulkinvite">
        {ok ? (
          <Notice kind="success" title={`Invited ${plural(ok, "person", "people")}`}>
            They appear under Members as Invited until they first sign in.
          </Notice>
        ) : null}
        {failed.length ? (
          <>
            <Notice kind={ok ? "warning" : "error"} title={`${plural(failed.length, "row")} not invited`} announce={!ok}>
              Download them with the reason for each, fix the file and choose it again.
            </Notice>
            <ul className="rgl-bulkinvite__failed" aria-label="Not invited">
              {failed.slice(0, 50).map((o, i) => (
                <li key={`${o.email}-${i}`}>
                  <span className="rgl-bulkinvite__email">{o.email || `Row ${o.row?.row ?? "?"}`}</span>
                  <span className="rgl-bulkinvite__why">{o.message}</span>
                </li>
              ))}
              {failed.length > 50 ? <li className="rgl-muted">and {plural(failed.length - 50, "more row")} in the download</li> : null}
            </ul>
          </>
        ) : null}
      </div>
    );
    footer = (
      <>
        {failed.length ? (
          <button
            type="button"
            className="rgl-button"
            onClick={() =>
              download(
                "members-not-invited.csv",
                toCsv([
                  ["email", "name", "role", "problem"],
                  ...failed.map((o) => [o.row?.email ?? o.email, o.row?.name, o.row ? titleOf(o.row.role) : "", o.message]),
                ]),
              )
            }
          >
            <CapIcon>
              <Download size={16} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">Download rows to fix</span>
          </button>
        ) : null}
        <button type="button" className="rgl-button rgl-button--primary" onClick={close}>
          Done
        </button>
      </>
    );
  }

  return (
    <Dialog open={open} onClose={close} heading={heading} size={step.at === "review" ? "lg" : "md"} footer={footer} className="rgl-bulkinvite-dialog">
      {lead && step.at === "choose" ? lead : null}
      {body}
    </Dialog>
  );
}

function order(r: InviteRow): number {
  return r.status === "error" ? 0 : r.status === "ready" ? 2 : 1;
}
