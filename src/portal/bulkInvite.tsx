import { Download } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Notice } from "../layout/feedback";
import { FileDrop } from "../ui/FileDrop";
import { ProgressBar } from "../ui/ProgressBar";
import { Dialog } from "../ui/Dialog";
import { downloadCsv as download, inviteTemplateCsv, planInvites, toCsv, type InvitePlan, type InviteRow } from "./csv";
import { RoleSelect } from "./members";
import { usePortal } from "./PortalContext";
import { rolesWithin } from "./privileges";
import { PortalError, type Invitation, type InviteOutcome, type PortalAdapter, type PortalUser } from "./types";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";
import { english, type Translate } from "../i18n/core";

export interface BulkInviteDialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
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

/** A counted line with its number in bold, wherever the language puts the number. */
function Counted({ text, n, locale = "en" }: { text: string; n: number; locale?: string }): ReactElement {
  const number = n.toLocaleString(locale);
  const at = text.indexOf(number);
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <strong>{number}</strong>
      {text.slice(at + number.length)}
    </>
  );
}

/** Send invitations in batches through inviteUsers, or one by one through inviteUser when the backend has no bulk call. */
export async function sendInvitations(
  adapter: PortalAdapter,
  list: Invitation[],
  onProgress?: (done: number) => void,
  batch = BATCH,
  t: Translate = english,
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
      for (const inv of list.slice(i))
        if (!sent.has(inv.email)) out.push({ email: inv.email, ok: false, message: t("portal.bulkInvite.notSent", { message }) });
      onProgress?.(list.length);
      return out;
    }
    onProgress?.(Math.min(list.length, i + batch));
  }
  return out;
}

const STATUS: Record<InviteRow["status"], MessageKey> = {
  ready: "portal.bulkInvite.ready",
  member: "portal.bulkInvite.skipped",
  invited: "portal.bulkInvite.skipped",
  duplicate: "portal.bulkInvite.skipped",
  error: "form.needsFixing",
};

/**
 * Invite many people from a CSV file: download a template, choose a file, check every row before anything is sent
 * (bad emails, unknown roles, people listed twice, people already in the organization), then send and see what
 * happened to each. Rows that weren't invited can be downloaded to fix and upload again.
 */
export function BulkInviteDialog({ open, onClose, onInvited, lead, heading: headingProp }: BulkInviteDialogProps): ReactElement {
  const t = useT();
  const heading = headingProp ?? t("portal.bulkInvite.inviteMembersFromA");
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
      if (head[0] === 0x50 && head[1] === 0x4b) throw new Error(t("portal.bulkInvite.isWorkbook", { fileName: file.name }));
      const text = await file.text();
      if (text.includes("\u0000")) throw new Error(t("portal.bulkInvite.notText", { fileName: file.name }));
      const plan = planInvites(text, { roles, defaultRole, existing: existing ?? [], t });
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
    const results = await sendInvitations(adapter, plan.invitations, (done) => id === runId.current && setStep({ at: "sending", done, total }), undefined, t);
    const rowOf = new Map(plan.rows.map((r) => [r.email, r]));
    const outcomes: Outcome[] = [
      ...results.map((o) => ({ ...o, row: rowOf.get(o.email) })),
      // Rows the file check stopped: they belong in the "to fix" download too.
      ...plan.rows
        .filter((r) => r.status === "error")
        .map((r): Outcome => ({ email: r.email, ok: false, message: r.message ?? t("form.needsFixing"), row: r })),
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
          {t("portal.bulkInvite.onePersonPerRow")}{" "}
          <Button variant="link" icon={<Download size={14} aria-hidden="true" />} onClick={() => download("invite-members.csv", inviteTemplateCsv(roles, t))}>
            {t("portal.bulkInvite.downloadATemplate")}
          </Button>
        </p>
        <FileDrop
          files={files}
          multiple={false}
          accept=".csv,.txt,text/csv,text/plain"
          maxSize={MAX_FILE}
          listLabel={t("portal.bulkInvite.chosenFile")}
          hint={t("portal.bulkInvite.aCsvFileUp")}
          onChange={(f) => {
            setFiles(f);
            setError(null);
          }}
        />
        <RoleSelect label={t("portal.bulkInvite.roleForRowsWithout")} roles={giveable} value={role} onChange={setRole} />
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    );
    footer = (
      <>
        <Button onClick={close}>{t("ui.cancel")}</Button>
        <Button variant="primary" disabled={!files[0] || !!error} onClick={() => files[0] && void read(files[0], role)}>
          {t("portal.bulkInvite.review")}
        </Button>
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
        <ul className="rgl-bulkinvite__summary" id={summaryId} aria-label={t("portal.bulkInvite.checked", { fileName: step.fileName })}>
          <li>
            <Counted text={t("portal.bulkInvite.toInvite", { n: c.ready })} n={c.ready} locale={t.locale} />
          </li>
          {skipped ? (
            <li>
              <Counted text={t("portal.bulkInvite.alreadyIn", { n: skipped })} n={skipped} locale={t.locale} />
            </li>
          ) : null}
          {c.error ? (
            <li className="rgl-bulkinvite__summary--error">
              <Counted text={t("portal.bulkInvite.toFix", { n: c.error })} n={c.error} locale={t.locale} />
            </li>
          ) : null}
        </ul>
        {c.error ? (
          <Notice kind="warning" announce={false}>
            {t("portal.bulkInvite.rowsToFixAre")}
          </Notice>
        ) : null}
        <div className="rgl-bulkinvite__scroll" tabIndex={0} role="region" aria-labelledby={summaryId}>
          <table className="rgl-orgmembers__table rgl-bulkinvite__table">
            <thead>
              <tr>
                <th scope="col">{t("portal.bulkInvite.row")}</th>
                <th scope="col">{t("portal.members.email")}</th>
                <th scope="col">{t("catalog.sortName")}</th>
                <th scope="col">{t("portal.members.role")}</th>
                <th scope="col">{t("portal.members.status")}</th>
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
                    <span className="rgl-bulkinvite__state">{t(STATUS[r.status])}</span>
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
        <Button
          onClick={() => {
            setFiles([]);
            setStep({ at: "choose" });
          }}
        >
          {t("portal.bulkInvite.chooseAnotherFile")}
        </Button>
        <Button variant="primary" disabled={!c.ready} onClick={() => void send(plan)}>
          {c.ready ? t("portal.bulkInvite.inviteCount", { n: c.ready }) : t("portal.bulkInvite.nobodyToInvite")}
        </Button>
      </>
    );
  } else if (step.at === "sending") {
    body = (
      <div className="rgl-bulkinvite">
        <ProgressBar
          label={t("portal.bulkInvite.sendingInvitations")}
          value={step.total ? step.done / step.total : undefined}
          text={t("portal.bulkInvite.progress", { done: step.done, total: step.total })}
        />
        <p className="rgl-muted">{t("portal.bulkInvite.closingThisDoesntStop")}</p>
      </div>
    );
    footer = <Button onClick={close}>{t("ui.close")}</Button>;
  } else {
    const ok = step.outcomes.filter((o) => o.ok).length;
    const failed = step.outcomes.filter((o): o is Extract<Outcome, { ok: false }> => !o.ok);
    body = (
      <div className="rgl-bulkinvite">
        {ok ? (
          <Notice kind="success" title={t("portal.bulkInvite.invitedCount", { n: ok })}>
            {t("portal.bulkInvite.theyAppearUnderMembers")}
          </Notice>
        ) : null}
        {failed.length ? (
          <>
            <Notice kind={ok ? "warning" : "error"} title={t("portal.bulkInvite.notInvitedCount", { n: failed.length })} announce={!ok}>
              {t("portal.bulkInvite.downloadThemWithThe")}
            </Notice>
            <ul className="rgl-bulkinvite__failed" aria-label={t("portal.bulkInvite.notInvited")}>
              {failed.slice(0, 50).map((o, i) => (
                <li key={`${o.email}-${i}`}>
                  <span className="rgl-bulkinvite__email">{o.email || t("portal.bulkInvite.row2", { row: o.row?.row ?? "?" })}</span>
                  <span className="rgl-bulkinvite__why">{o.message}</span>
                </li>
              ))}
              {failed.length > 50 ? <li className="rgl-muted">{t("portal.bulkInvite.moreRows", { n: failed.length - 50 })}</li> : null}
            </ul>
          </>
        ) : null}
      </div>
    );
    footer = (
      <>
        {failed.length ? (
          <Button
            onClick={() =>
              download(
                "members-not-invited.csv",
                toCsv([
                  ["email", "name", "role", "problem"],
                  ...failed.map((o) => [o.row?.email ?? o.email, o.row?.name, o.row ? titleOf(o.row.role) : "", o.message]),
                ]),
              )
            }
            icon={<Download size={16} aria-hidden="true" />}
          >
            {t("portal.bulkInvite.downloadRowsToFix")}
          </Button>
        ) : null}
        <Button variant="primary" onClick={close}>
          {t("ui.done")}
        </Button>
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
