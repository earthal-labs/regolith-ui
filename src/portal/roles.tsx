import { Check, MoreHorizontal, Plus, ShieldCheck } from "lucide-react";
import { useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { Chip } from "../ui/Chip";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Dialog } from "../ui/Dialog";
import { Dropdown } from "../ui/Dropdown";
import { FormActions } from "../ui/FormActions";
import { usePaged } from "../ui/Pagination";
import { RowList } from "../ui/RowList";
import { Switch } from "../ui/Switch";
import { TextField } from "../ui/TextField";
import { usePortal } from "./PortalContext";
import { BUILT_IN_ROLES, roleWords } from "./privileges";
import type { PortalRole, Privilege } from "./types";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";
import type { MessageKey } from "../i18n/messages";

/** Every built-in privilege, grouped and named for people. */
export const PRIVILEGE_GROUPS: { title: MessageKey; privileges: { id: Privilege; label: MessageKey }[] }[] = [
  {
    title: "portal.roles.content",
    privileges: [
      { id: "content:create", label: "app.addData" },
      { id: "content:edit-own", label: "portal.roles.editAndDeleteTheir" },
      { id: "content:edit-any", label: "portal.roles.editAndDeleteAny" },
    ],
  },
  {
    title: "portal.roles.sharing",
    privileges: [
      { id: "share:groups", label: "portal.roles.shareWithGroups" },
      { id: "share:org", label: "portal.roles.shareWithTheOrganization" },
      { id: "share:public", label: "portal.roles.shareWithEveryone" },
    ],
  },
  {
    title: "app.groups",
    privileges: [
      { id: "groups:join", label: "portal.roles.joinOpenGroups" },
      { id: "groups:create", label: "portal.roles.createGroups" },
      { id: "groups:manage-any", label: "portal.roles.manageAnyGroup" },
    ],
  },
  {
    title: "site.organization",
    privileges: [
      { id: "members:view", label: "portal.roles.seeMembers" },
      { id: "members:manage", label: "portal.roles.inviteAndManageMembers" },
      { id: "portal:configure", label: "portal.roles.changeOrganizationSettings" },
    ],
  },
];

const BUILT_IN = new Set(BUILT_IN_ROLES.map((r) => r.id));
const ALL = PRIVILEGE_GROUPS.flatMap((g) => g.privileges.map((p) => p.id));

/** "Add data, share with everyone and 4 more": what a role allows, in a line. */
function allows(role: PortalRole, t: Translate = english): string {
  const labels = PRIVILEGE_GROUPS.flatMap((g) => g.privileges).filter((p) => role.privileges.includes(p.id));
  if (!labels.length) return t("portal.roles.seesWhatIsShared");
  if (labels.length === ALL.length) return t("portal.roles.everything");
  return `${labels.length} of ${ALL.length} privileges`;
}

export interface RolesPanelProps {
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * Organization > Roles (needs "portal:configure"): the roles members can hold and what each allows. Built-in roles
 * open read-only; custom roles (with the adapter's saveRole) can be made, changed and deleted.
 */
export function RolesPanel({ headingLevel = 2, className }: RolesPanelProps): ReactElement | null {
  const t = useT();
  const { adapter, can, roles, refresh, changed } = usePortal();
  const [editing, setEditing] = useState<PortalRole | null>(null);
  const [deleting, setDeleting] = useState<PortalRole | null>(null);
  const page = usePaged(roles, 20, t("portal.roles.rolePages"));
  if (!can("portal:configure")) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  const editable = !!adapter.saveRole;
  const done = () => {
    refresh();
    changed();
  };
  return (
    <section className={["rgl-orgmembers rgl-roles", className].filter(Boolean).join(" ")} aria-labelledby="rgl-roles-h">
      <div className="rgl-orgmembers__head">
        <H id="rgl-roles-h" className="rgl-orgmembers__title">
          Roles<span className="rgl-members__count"> ({roles.length})</span>
        </H>
        {editable ? (
          <Button
            variant="primary"
            onClick={() => setEditing({ id: "", title: "", privileges: ["groups:join", "members:view"] })}
            icon={<Plus size={16} aria-hidden="true" />}
          >
            {t("portal.roles.newRole")}
          </Button>
        ) : null}
      </div>
      <RowList
        label={t("portal.roles.roles")}
        items={page.items.map((r) => {
          const builtIn = BUILT_IN.has(r.id);
          return {
            id: r.id,
            lead: (
              <span className="rgl-roles__icon" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
            ),
            title: roleWords(r, t).title,
            badge: builtIn ? <Chip size="sm">{t("portal.roles.builtIn")}</Chip> : undefined,
            meta: r.description ? roleWords(r, t).description : allows(r, t),
            action:
              builtIn || !editable ? (
                <Button onClick={() => setEditing(r)}>{t("item.view")}</Button>
              ) : (
                <>
                  <Button onClick={() => setEditing(r)}>{t("portal.roles.edit")}</Button>
                  {adapter.deleteRole ? (
                    <Dropdown
                      label={t("portal.roles.moreFor", { title: roleWords(r, t).title })}
                      trigger={<MoreHorizontal size={18} aria-hidden="true" />}
                      items={[{ label: t("ui.delete"), onSelect: () => setDeleting(r) }]}
                    />
                  ) : null}
                </>
              ),
          };
        })}
      />
      {page.pagination}
      {editing ? (
        <RoleDialog
          role={editing}
          readOnly={BUILT_IN.has(editing.id) || !editable}
          onClose={() => setEditing(null)}
          onSave={async (role) => {
            await adapter.saveRole!(role);
            done();
          }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          open
          onClose={() => setDeleting(null)}
          kind="danger"
          heading={t("portal.roles.delete", { title: roleWords(deleting, t).title })}
          confirmLabel={t("portal.roles.deleteRole")}
          onConfirm={async () => {
            await adapter.deleteRole!(deleting.id);
            done();
          }}
        >
          <p>{t("portal.roles.nobodyCanBeGiven")}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}

function RoleDialog({
  role,
  readOnly,
  onClose,
  onSave,
}: {
  role: PortalRole;
  readOnly: boolean;
  onClose: () => void;
  onSave: (role: PortalRole) => Promise<void>;
}) {
  const t = useT();
  const [draft, setDraft] = useState<PortalRole>(role);
  const [error, setError] = useState<string | null>(null);
  const toggle = (p: Privilege, on: boolean) => setDraft((d) => ({ ...d, privileges: on ? [...d.privileges, p] : d.privileges.filter((x) => x !== p) }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(role);
  return (
    <Dialog
      open
      onClose={onClose}
      heading={readOnly ? roleWords(role, t).title : role.id ? t("portal.roles.edit2", { title: roleWords(role, t).title }) : t("portal.roles.newRole")}
      footer={
        readOnly ? (
          <FormActions onCancel={onClose} cancelLabel={t("ui.close")} />
        ) : (
          <FormActions
            onCancel={onClose}
            disabled={!draft.title.trim() || !dirty}
            onSave={async () => {
              setError(null);
              try {
                await onSave({ ...draft, title: draft.title.trim() });
                onClose();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
                throw e;
              }
            }}
          />
        )
      }
    >
      <div className="rgl-roledialog">
        {readOnly ? null : (
          <TextField
            label={t("catalog.sortName")}
            value={draft.title}
            onChange={(title) => setDraft((d) => ({ ...d, title }))}
            placeholder={t("portal.roles.dataSteward")}
          />
        )}
        {PRIVILEGE_GROUPS.map((g) => (
          <fieldset key={g.title} className="rgl-roledialog__group">
            <legend className="rgl-roledialog__legend">{t(g.title)}</legend>
            {g.privileges.map((p) =>
              readOnly ? (
                <p key={p.id} className="rgl-roledialog__fixed" data-on={draft.privileges.includes(p.id) || undefined}>
                  <span className="rgl-roledialog__mark" aria-hidden="true">
                    {draft.privileges.includes(p.id) ? <Check size={16} /> : null}
                  </span>
                  <span>{t(p.label)}</span>
                  <span className="rgl-visually-hidden">{draft.privileges.includes(p.id) ? ": yes" : ": no"}</span>
                </p>
              ) : (
                <Switch key={p.id} label={t(p.label)} checked={draft.privileges.includes(p.id)} onChange={(on) => toggle(p.id, on)} />
              ),
            )}
          </fieldset>
        ))}
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
