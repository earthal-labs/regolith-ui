import { Check, MoreHorizontal, Plus, ShieldCheck } from "lucide-react";
import { useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { CapIcon } from "../ui/CapIcon";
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
import { BUILT_IN_ROLES } from "./privileges";
import type { PortalRole, Privilege } from "./types";

/** Every built-in privilege, grouped and named for people. */
export const PRIVILEGE_GROUPS: { title: string; privileges: { id: Privilege; label: string }[] }[] = [
  {
    title: "Content",
    privileges: [
      { id: "content:create", label: "Add data" },
      { id: "content:edit-own", label: "Edit and delete their own items" },
      { id: "content:edit-any", label: "Edit and delete any item" },
    ],
  },
  {
    title: "Sharing",
    privileges: [
      { id: "share:groups", label: "Share with groups" },
      { id: "share:org", label: "Share with the organization" },
      { id: "share:public", label: "Share with everyone" },
    ],
  },
  {
    title: "Groups",
    privileges: [
      { id: "groups:join", label: "Join open groups" },
      { id: "groups:create", label: "Create groups" },
      { id: "groups:manage-any", label: "Manage any group" },
    ],
  },
  {
    title: "Organization",
    privileges: [
      { id: "members:view", label: "See members" },
      { id: "members:manage", label: "Invite and manage members" },
      { id: "portal:configure", label: "Change organization settings" },
    ],
  },
];

const BUILT_IN = new Set(BUILT_IN_ROLES.map((r) => r.id));
const ALL = PRIVILEGE_GROUPS.flatMap((g) => g.privileges.map((p) => p.id));

/** "Add data, share with everyone and 4 more": what a role allows, in a line. */
function allows(role: PortalRole): string {
  const labels = PRIVILEGE_GROUPS.flatMap((g) => g.privileges).filter((p) => role.privileges.includes(p.id));
  if (!labels.length) return "Sees what is shared with them";
  if (labels.length === ALL.length) return "Everything";
  return `${labels.length} of ${ALL.length} privileges`;
}

export interface RolesPanelProps {
  headingLevel?: 2 | 3;
  className?: string;
}

/**
 * Organization > Roles (needs "portal:configure"): the roles members can hold and what each allows. Built-in roles
 * open read-only; custom roles (with the adapter's saveRole) can be made, changed and deleted.
 */
export function RolesPanel({ headingLevel = 2, className }: RolesPanelProps): ReactElement | null {
  const { adapter, can, roles, refresh, changed } = usePortal();
  const [editing, setEditing] = useState<PortalRole | null>(null);
  const [deleting, setDeleting] = useState<PortalRole | null>(null);
  const page = usePaged(roles, 20, "Role pages");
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
          <button
            type="button"
            className="rgl-button rgl-button--primary"
            onClick={() => setEditing({ id: "", title: "", privileges: ["groups:join", "members:view"] })}
          >
            <CapIcon>
              <Plus size={16} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">New role</span>
          </button>
        ) : null}
      </div>
      <RowList
        label="Roles"
        items={page.items.map((r) => {
          const builtIn = BUILT_IN.has(r.id);
          return {
            id: r.id,
            lead: (
              <span className="rgl-roles__icon" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
            ),
            title: r.title,
            badge: builtIn ? <Chip size="sm">Built-in</Chip> : undefined,
            meta: r.description ?? allows(r),
            action:
              builtIn || !editable ? (
                <button type="button" className="rgl-button" onClick={() => setEditing(r)}>
                  <span className="rgl-trim">View</span>
                </button>
              ) : (
                <>
                  <button type="button" className="rgl-button" onClick={() => setEditing(r)}>
                    <span className="rgl-trim">Edit</span>
                  </button>
                  {adapter.deleteRole ? (
                    <Dropdown
                      label={`More for ${r.title}`}
                      triggerClassName="rgl-icon-button"
                      trigger={<MoreHorizontal size={18} aria-hidden="true" />}
                      items={[{ label: "Delete", onSelect: () => setDeleting(r) }]}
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
          heading={`Delete ${deleting.title}?`}
          confirmLabel="Delete role"
          onConfirm={async () => {
            await adapter.deleteRole!(deleting.id);
            done();
          }}
        >
          <p>Nobody can be given this role afterwards.</p>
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
  const [draft, setDraft] = useState<PortalRole>(role);
  const [error, setError] = useState<string | null>(null);
  const toggle = (p: Privilege, on: boolean) => setDraft((d) => ({ ...d, privileges: on ? [...d.privileges, p] : d.privileges.filter((x) => x !== p) }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(role);
  return (
    <Dialog
      open
      onClose={onClose}
      heading={readOnly ? role.title : role.id ? `Edit ${role.title}` : "New role"}
      footer={
        readOnly ? (
          <div className="rgl-formactions">
            <button type="button" className="rgl-button" onClick={onClose}>
              <span className="rgl-trim">Close</span>
            </button>
          </div>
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
        {readOnly ? null : <TextField label="Name" value={draft.title} onChange={(title) => setDraft((d) => ({ ...d, title }))} placeholder="Data steward" />}
        {PRIVILEGE_GROUPS.map((g) => (
          <fieldset key={g.title} className="rgl-roledialog__group">
            <legend className="rgl-roledialog__legend">{g.title}</legend>
            {g.privileges.map((p) =>
              readOnly ? (
                <p key={p.id} className="rgl-roledialog__fixed" data-on={draft.privileges.includes(p.id) || undefined}>
                  <span className="rgl-roledialog__mark" aria-hidden="true">
                    {draft.privileges.includes(p.id) ? <Check size={16} /> : null}
                  </span>
                  <span>{p.label}</span>
                  <span className="rgl-visually-hidden">{draft.privileges.includes(p.id) ? ": yes" : ": no"}</span>
                </p>
              ) : (
                <Switch key={p.id} label={p.label} checked={draft.privileges.includes(p.id)} onChange={(on) => toggle(p.id, on)} />
              ),
            )}
          </fieldset>
        ))}
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
