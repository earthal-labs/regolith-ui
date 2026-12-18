import { Select } from "../ui/Select";
import { Lock, MoreHorizontal, UserPlus, Users } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Notice } from "../layout/feedback";
import { PageHeader } from "../layout/PageHeader";
import { ActionButton } from "../ui/ActionButton";
import { Avatar } from "../ui/Avatar";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Dialog } from "../ui/Dialog";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { SearchBox } from "../ui/SearchBox";
import { usePaged } from "../ui/Pagination";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { TextField } from "../ui/TextField";
import { SegmentedControl } from "../ui/SegmentedControl";
import { BulkInviteDialog } from "./bulkInvite";
import { usePortal, usePortalQuery } from "./PortalContext";
import { privilegesOf, roleWords, rolesWithin } from "./privileges";
import type { PortalRole, PortalUser } from "./types";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";
import { english, type Translate } from "../i18n/core";

export interface RoleSelectProps {
  /** The selected role's id. */
  value: string;
  /** Called with the newly selected role's id. */
  onChange: (roleId: string) => void;
  /** The roles to offer. */
  roles: PortalRole[];
  /** Visible label. Default "Role". */
  label?: string;
  /** Hide the visible label (screen readers keep it). */
  hideLabel?: boolean;
  /** Turn the control off. */
  disabled?: boolean;
  /** Show the chosen role's description under the select. Default true when the label shows. */
  describe?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Pick one of the organization's roles. The chosen role's description says what it allows. */
export function RoleSelect({ value, onChange, roles, label: labelProp, hideLabel, disabled, describe = !hideLabel, className }: RoleSelectProps) {
  const t = useT();
  const label = labelProp ?? t("portal.members.role");
  const role = roles.find((r) => r.id === value);
  return (
    <Select
      className={["rgl-roleselect", className].filter(Boolean).join(" ")}
      label={label}
      hideLabel={hideLabel}
      disabled={disabled}
      value={value}
      onChange={onChange}
      options={[...roles.map((r) => ({ value: r.id, label: roleWords(r, t).title })), ...(!role ? [{ value, label: value }] : [])]}
      message={describe && role ? roleWords(role, t).description || undefined : undefined}
    />
  );
}

export interface MembersTableProps {
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4;
  /**
   * Make it a page: this title (with the member count and Invite members) as the page heading, laid out like the
   * Groups page. Without it, a "Members" section heading.
   */
  pageTitle?: string;
  /** Something before the search box on the tool row, e.g. the Organization page's section toggle. */
  toolbarStart?: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const STATUS_LABEL: Record<"active" | "invited" | "disabled", MessageKey> = {
  active: "portal.members.active",
  invited: "portal.members.invited",
  disabled: "portal.members.disabled",
};

function seen(iso: string | undefined, t: Translate = english): string {
  if (!iso) return t("portal.members.never");
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return t("portal.members.never");
  const days = Math.floor((Date.now() - at) / 86_400_000);
  if (days < 1) return t("portal.members.today");
  if (days < 2) return t("portal.members.yesterday");
  if (days < 30) return t("portal.members.daysAgo", { days });
  return new Date(at).toLocaleDateString(t.locale, { year: "numeric", month: "short", day: "numeric" });
}

/**
 * The organization's members. Anyone with "members:view" sees names and roles;
 * administrators ("members:manage") also see emails, invite people, change roles, and disable or remove members.
 */
export function MembersTable({ headingLevel = 2, pageTitle, toolbarStart, className }: MembersTableProps) {
  const t = useT();
  const { adapter, self, roles, can, changed, refresh } = usePortal();
  const [text, setText] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<PortalUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const users = usePortalQuery((a) => (can("members:view") ? a.listUsers() : Promise.resolve([])), [self?.id]);
  const manage = can("members:manage");
  const filterId = useId();
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const titleOf = (r: string) => {
    const found = roles.find((x) => x.id === r);
    return found ? roleWords(found, t).title : r;
  };
  // Only roles within the person's own privileges can be given, and a member whose role holds more can't be changed.
  const giveable = useMemo(() => rolesWithin(roles, self), [roles, self]);
  const canChange = (u: PortalUser) => giveable.some((r) => r.id === u.role);
  const admins = useMemo(
    () => (users.data ?? []).filter((u) => u.status === "active" && privilegesOf(u.role, roles).includes("members:manage")).map((u) => u.id),
    [users.data, roles],
  );

  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (users.data ?? [])
      .filter((u) => (!roleFilter || u.role === roleFilter) && (!q || `${u.name ?? ""} ${u.email ?? ""}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.name ?? a.email ?? "").localeCompare(b.name ?? b.email ?? ""));
  }, [users.data, text, roleFilter]);
  const page = usePaged(shown, 25, t("portal.groups.memberPages"), `${roleFilter}:${text}`);

  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    setError(null);
    try {
      await fn();
      changed();
      after?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!can("members:view")) return null;
  const invite = manage ? (
    <Button variant="primary" onClick={() => setInviting(true)} icon={<UserPlus size={16} aria-hidden="true" />}>
      {t("portal.members.inviteMembers")}
    </Button>
  ) : null;

  return (
    <section className={["rgl-orgmembers", className].filter(Boolean).join(" ")} aria-labelledby={filterId + "h"}>
      {/* Invite members: the page's main action, at the right of its heading. */}
      {pageTitle ? (
        <PageHeader id={filterId + "h"} title={pageTitle} count={users.data?.length} actions={invite} />
      ) : (
        <div className="rgl-orgmembers__head">
          <H id={filterId + "h"} className="rgl-orgmembers__title">
            {t("portal.organization.members")}
            {users.data ? <span className="rgl-members__count"> ({users.data.length})</span> : null}
          </H>
          {invite}
        </div>
      )}
      <div className="rgl-orgmembers__toolbar">
        {toolbarStart}
        {/* The filter leads, then the search, as on My content and Groups. */}
        <Select
          className="rgl-orgmembers__role"
          size="lg"
          label={t("portal.members.showRole")}
          hideLabel
          value={roleFilter}
          onChange={setRoleFilter}
          options={[{ value: "", label: t("portal.members.allRoles") }, ...roles.map((r) => ({ value: r.id, label: roleWords(r, t).title }))]}
        />
        <SearchBox size="lg" label={t("portal.members.searchMembers")} value={text} onChange={setText} placeholder={t("portal.members.searchByNameOr")} />
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {users.error ? <Notice kind="error">{users.error}</Notice> : null}
      {users.loading && !users.data ? (
        <Skeleton shape="rect" height="16rem" />
      ) : shown.length ? (
        <>
          <div className="rgl-orgmembers__scroll">
            <table className="rgl-orgmembers__table rgl-orgmembers__table--people">
              <thead>
                <tr>
                  <th scope="col">{t("catalog.sortName")}</th>
                  <th scope="col">{t("portal.members.role")}</th>
                  {manage ? <th scope="col">{t("portal.members.status")}</th> : null}
                  {manage ? <th scope="col">{t("portal.members.lastSignIn")}</th> : null}
                  {manage ? (
                    <th scope="col">
                      <span className="rgl-visually-hidden">{t("portal.members.actions")}</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {page.items.map((u) => {
                  const name = u.name ?? u.email ?? t("portal.groups.unnamedMember");
                  const isSelf = u.id === self?.id;
                  // Every site keeps an administrator: the only one's role can't be changed, and they can't be disabled or
                  // removed (the server refuses it too).
                  const onlyAdmin = admins.length === 1 && admins[0] === u.id;
                  const items: MenuItem[] = [];
                  if (manage && !isSelf && !onlyAdmin) {
                    if (u.status === "disabled")
                      items.push({ label: t("portal.members.enable"), onSelect: () => void run(() => adapter.updateUser(u.id, { status: "active" })) });
                    else if (u.status === "active")
                      items.push({ label: t("portal.members.disable"), onSelect: () => void run(() => adapter.updateUser(u.id, { status: "disabled" })) });
                    items.push({
                      label: u.status === "invited" ? t("portal.members.cancelInvitation") : t("portal.members.removeFromOrganization"),
                      onSelect: () => setRemoving(u),
                    });
                  }
                  return (
                    <tr key={u.id} className={u.status === "disabled" ? "rgl-orgmembers__row--off" : undefined}>
                      <th scope="row" className="rgl-orgmembers__whocell">
                        <span className="rgl-orgmembers__person">
                          <Avatar name={name} src={u.imageUrl} size="sm" decorative />
                          <span className="rgl-orgmembers__who">
                            <span className="rgl-orgmembers__name">
                              {name}
                              {isSelf ? <span className="rgl-muted"> {t("portal.you")}</span> : null}
                            </span>
                            {manage && u.name && u.email ? <span className="rgl-orgmembers__email">{u.email}</span> : null}
                          </span>
                        </span>
                      </th>
                      <td className="rgl-orgmembers__rolecell">
                        {manage && onlyAdmin ? (
                          <span className="rgl-orgmembers__locked" title={t("portal.members.everySiteNeedsAn")}>
                            {titleOf(u.role)}
                            <Lock size={14} aria-hidden="true" />
                            <span className="rgl-visually-hidden"> {t("portal.members.onlyAdministrator")}</span>
                          </span>
                        ) : manage && canChange(u) ? (
                          <RoleSelect
                            label={t("portal.members.roleOf", { name })}
                            hideLabel
                            roles={giveable}
                            value={u.role}
                            onChange={(role) => void run(() => adapter.updateUser(u.id, { role }), isSelf ? refresh : undefined)}
                          />
                        ) : (
                          titleOf(u.role)
                        )}
                      </td>
                      {manage ? (
                        <td className={`rgl-orgmembers__status${u.status === "active" ? " rgl-orgmembers__status--active" : ""}`}>
                          {t(STATUS_LABEL[u.status])}
                        </td>
                      ) : null}
                      {manage ? (
                        <td className={`rgl-orgmembers__seen${u.status === "invited" ? " rgl-orgmembers__seen--none" : ""}`}>
                          <span className="rgl-orgmembers__seenlabel">{t("portal.members.lastSignIn")} </span>
                          {u.status === "invited" ? "—" : seen(u.lastSeen, t)}
                        </td>
                      ) : null}
                      {manage ? (
                        <td className="rgl-orgmembers__actions">
                          {items.length ? (
                            <Dropdown label={t("portal.groups.change", { name })} trigger={<MoreHorizontal size={18} aria-hidden="true" />} items={items} />
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {page.pagination}
        </>
      ) : (
        <EmptyState
          icon={<Users size={28} />}
          heading={t("portal.members.noMembersMatch")}
          headingLevel={headingLevel === 4 ? 4 : ((headingLevel + 1) as 3 | 4)}
        >
          {t("portal.members.tryAnotherNameOr")}
        </EmptyState>
      )}
      {manage ? <InviteMembersDialog open={inviting} onClose={() => setInviting(false)} /> : null}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        kind="danger"
        heading={
          removing?.status === "invited"
            ? t("portal.members.cancelTheInvitationTo", { email: removing.email ?? t("portal.members.them") })
            : t("portal.groups.remove", { removing: removing?.name ?? removing?.email ?? t("portal.thisMember") })
        }
        confirmLabel={removing?.status === "invited" ? t("portal.members.cancelInvitation") : t("portal.site.remove")}
        cancelLabel={t("portal.members.keep")}
        onConfirm={() => run(() => adapter.removeUser(removing!.id))}
      >
        {removing?.status === "invited" ? t("portal.members.theLinkInTheir") : t("portal.members.theyCanNoLonger")}
      </ConfirmDialog>
    </section>
  );
}

export interface InviteDialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** Called with the new member once the invitation is sent. */
  onInvited?: (user: PortalUser) => void;
  /** Shown above the fields (InviteMembersDialog's one/many switch). */
  lead?: ReactNode;
  /** The dialog's heading. Default "Invite a member". */
  heading?: string;
}

/**
 * Invite members, one or many: a switch at the top picks the form. One person takes an email, a name and a role;
 * many takes a CSV file (BulkInviteDialog), checked row by row before anything is sent.
 */
export function InviteMembersDialog({ open, onClose }: { open: boolean; onClose: () => void }): ReactElement {
  const t = useT();
  const [mode, setModeState] = useState<"one" | "many">("one");
  // Switching closes one dialog and opens the other; the browser then reports the first as closed. Only the dialog in
  // use may close the whole thing.
  const current = useRef(mode);
  const setMode = (m: "one" | "many") => {
    current.current = m;
    setModeState(m);
  };
  useEffect(() => {
    if (open) setMode("one");
  }, [open]);
  const closeFrom = (m: "one" | "many") => () => {
    if (current.current === m) onClose();
  };
  const lead = (
    <SegmentedControl
      label={t("portal.members.whoToInvite")}
      hideLabel
      className="rgl-invitemode"
      options={[
        { value: "one", label: t("portal.members.onePerson") },
        { value: "many", label: t("portal.members.manyFromAFile") },
      ]}
      value={mode}
      onChange={setMode}
    />
  );
  return (
    <>
      <InviteDialog open={open && mode === "one"} onClose={closeFrom("one")} lead={lead} heading={t("portal.members.inviteMembers")} />
      <BulkInviteDialog open={open && mode === "many"} onClose={closeFrom("many")} lead={lead} heading={t("portal.members.inviteMembers")} />
    </>
  );
}

/** Invite someone by email with a role. How the invitation is delivered is up to the backend. */
export function InviteDialog({ open, onClose, onInvited, lead, heading: headingProp }: InviteDialogProps) {
  const t = useT();
  const heading = headingProp ?? t("portal.members.inviteAMember");
  const { adapter, self, roles: all, changed } = usePortal();
  const roles = useMemo(() => rolesWithin(all, self), [all, self]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("viewer");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEmail("");
    setName("");
    setError(null);
    setRole(roles.find((r) => r.id === "viewer")?.id ?? roles[0]?.id ?? "viewer");
  }, [open, roles]);

  const submit = async () => {
    setError(null);
    try {
      const u = await adapter.inviteUser({ email: email.trim(), name: name.trim() || undefined, role });
      changed();
      onInvited?.(u);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={heading}
      size={lead ? "md" : "sm"}
      footer={
        <>
          <Button onClick={onClose}>{t("ui.cancel")}</Button>
          <ActionButton kind="primary" onClick={submit} disabled={!email.trim()} busyLabel={t("portal.members.inviting")}>
            {t("portal.members.sendInvitation")}
          </ActionButton>
        </>
      }
    >
      {lead}
      <form
        className="rgl-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim()) void submit().catch(() => undefined);
        }}
      >
        <TextField label={t("portal.members.email")} type="email" value={email} onChange={setEmail} required autoComplete="off" inputMode="email" />
        <TextField label={t("catalog.sortName")} value={name} onChange={setName} />
        <RoleSelect roles={roles} value={role} onChange={setRole} />
        {error ? <Notice kind="error">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}
