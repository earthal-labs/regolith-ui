import { KeyRound, Plus, Trash2 } from "lucide-react";
import { useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CopyField } from "../ui/CopyField";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { RowList } from "../ui/RowList";
import { Select } from "../ui/Select";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { TextField } from "../ui/TextField";
import { useT } from "../i18n/I18n";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { AccessToken } from "./types";

export interface AccessTokensProps {
  /** Level of the section heading. Default 2. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** How long a new token lasts, in days. Every token runs out: a forgotten one stops working by itself. */
const LIFETIMES = [30, 90, 365];

/**
 * Access tokens on the Account page: the person's tokens for scripts and tools that can't sign in (each acts as them,
 * until it runs out or is revoked), with New token and Revoke. A new token is shown once. Needs the adapter's
 * listTokens, createToken and revokeToken.
 */
export function AccessTokens({ headingLevel = 2, className }: AccessTokensProps): ReactElement | null {
  const t = useT();
  const { adapter, self } = usePortal();
  const [revision, setRevision] = useState(0);
  const list = usePortalQuery((a) => (self && a.listTokens ? a.listTokens() : Promise.resolve([])), [self?.id, revision]);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<AccessToken | null>(null);
  if (!self || !adapter.listTokens || !adapter.createToken || !adapter.revokeToken) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  const date = (iso?: string) => (iso ? new Intl.DateTimeFormat(t.locale, { year: "numeric", month: "short", day: "numeric" }).format(new Date(iso)) : "");
  return (
    <section className={["rgl-acct__section", className].filter(Boolean).join(" ")} aria-labelledby="rgl-account-tokens">
      <div className="rgl-acct__head">
        <H id="rgl-account-tokens" className="rgl-acct__title">
          {t("portal.tokens.title")}
        </H>
        <Button onClick={() => setCreating(true)} icon={<Plus size={16} aria-hidden="true" />}>
          {t("portal.tokens.new")}
        </Button>
      </div>
      <p className="rgl-muted">{t("portal.tokens.intro")}</p>
      {list.error ? <Notice kind="error">{list.error}</Notice> : null}
      {list.loading && !list.data ? (
        <Skeleton shape="rect" height="5rem" />
      ) : list.data?.length ? (
        <RowList
          label={t("portal.tokens.title")}
          items={list.data.map((tok) => ({
            id: tok.id,
            lead: <KeyRound size={18} aria-hidden="true" />,
            title: tok.name,
            meta: [t("portal.tokens.created", { date: date(tok.created) }), t("portal.tokens.expires", { date: date(tok.expires) })].join(" · "),
            action: (
              <Button variant="danger" size="sm" onClick={() => setRevoking(tok)} icon={<Trash2 size={14} aria-hidden="true" />}>
                {t("portal.tokens.revoke")}
              </Button>
            ),
          }))}
        />
      ) : (
        <EmptyState icon={<KeyRound size={20} />} heading={t("portal.tokens.none")} headingLevel={3} compact>
          {null}
        </EmptyState>
      )}
      <NewTokenDialog open={creating} onClose={() => setCreating(false)} onCreated={() => setRevision((r) => r + 1)} />
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        heading={t("portal.tokens.revokeQ", { name: revoking?.name ?? "" })}
        confirmLabel={t("portal.tokens.revoke")}
        kind="danger"
        onConfirm={async () => {
          if (!revoking) return;
          await adapter.revokeToken!(revoking.id);
          setRevision((r) => r + 1);
        }}
      >
        <p>{t("portal.tokens.revokeWarning")}</p>
      </ConfirmDialog>
    </section>
  );
}

function NewTokenDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }): ReactElement {
  const t = useT();
  const { adapter } = usePortal();
  const [name, setName] = useState("");
  const [days, setDays] = useState(90);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const close = () => {
    setName("");
    setToken("");
    setError("");
    onClose();
  };
  const create = async () => {
    setError("");
    try {
      const made = await adapter.createToken!({ name: name.trim(), days });
      setToken(made.token);
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      heading={t("portal.tokens.new")}
      footer={
        token ? (
          <Button variant="primary" onClick={close}>
            {t("portal.fileLinks.done")}
          </Button>
        ) : (
          <FormActions onCancel={close} onSave={create} saveLabel={t("portal.tokens.create")} disabled={!name.trim()} />
        )
      }
    >
      {token ? (
        <>
          <Notice kind="warning">{t("portal.tokens.copyNow")}</Notice>
          <CopyField label={t("portal.tokens.token")} value={token} />
        </>
      ) : (
        <div className="rgl-form">
          <TextField label={t("portal.tokens.name")} hint={t("portal.tokens.nameHint")} value={name} onChange={setName} maxLength={60} />
          <Select
            label={t("portal.tokens.lastsFor")}
            value={String(days)}
            onChange={(v) => setDays(Number(v))}
            options={LIFETIMES.map((d) => ({ value: String(d), label: t("portal.fileLinks.days", { days: d }) }))}
          />
          {error ? <Notice kind="error">{error}</Notice> : null}
        </div>
      )}
    </Dialog>
  );
}
