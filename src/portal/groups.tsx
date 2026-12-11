import { MoreHorizontal, Plus, UserPlus, Users } from "lucide-react";
import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { DatasetCard } from "../discovery/DatasetCard";
import { Notice } from "../layout/feedback";
import { PageHeader } from "../layout/PageHeader";
import { ActionButton } from "../ui/ActionButton";
import { Avatar } from "../ui/Avatar";
import { CapIcon } from "../ui/CapIcon";
import { Chip } from "../ui/Chip";
import { Combobox } from "../ui/Combobox";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { Dropdown } from "../ui/Dropdown";
import { SearchBox } from "../ui/SearchBox";
import { SegmentedControl } from "../ui/SegmentedControl";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePaged } from "../ui/Pagination";
import { TextField } from "../ui/TextField";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel, can, canManageGroup } from "./privileges";
import type { Access, GroupMember, JoinPolicy, NewGroup, PortalGroup } from "./types";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface GroupCardProps {
  group: PortalGroup;
  href?: string;
  onOpen?: () => void;
  layout?: "grid" | "list";
  headingLevel?: 2 | 3 | 4;
}

/** A group as a card: its picture (or initials), name, summary, and how many members and items it has. */
export function GroupCard({ group, href, onOpen, layout, headingLevel }: GroupCardProps) {
  const meta = [
    group.memberCount !== undefined ? plural(group.memberCount, "member") : null,
    group.itemCount !== undefined ? plural(group.itemCount, "item") : null,
  ].filter((m): m is string => !!m);
  return (
    <DatasetCard
      title={group.title}
      href={href}
      onOpen={onOpen}
      description={group.summary}
      thumbnail={group.thumbnailUrl ?? <GroupPicture group={group} />}
      tags={group.tags}
      meta={meta.length ? [meta.join(" · ")] : undefined}
      layout={layout}
      headingLevel={headingLevel}
    />
  );
}

function GroupPicture({ group }: { group: Pick<PortalGroup, "title"> }) {
  return (
    <span className="rgl-grouppic">
      <Avatar name={group.title} shape="square" size="xl" decorative />
    </span>
  );
}

export interface GroupsBrowserProps {
  /** Where a group's page is, e.g. (g) => `#/groups/${g.id}`. */
  groupHref?: (group: PortalGroup) => string;
  onOpenGroup?: (group: PortalGroup) => void;
  /** Called with a group made with the Create group button. */
  onCreated?: (group: PortalGroup) => void;
  headingLevel?: 2 | 3 | 4;
  /** The page's own title ("Groups"): shown as the page heading (h1), with the count and Create group beside it. */
  title?: string;
  className?: string;
}

/**
 * The groups someone can see: My groups or all groups, a search, and a Create
 * group button for roles that may create one. Groups the person can't see are never listed or counted.
 */
export function GroupsBrowser({ groupHref, onOpenGroup, onCreated, headingLevel = 3, title, className }: GroupsBrowserProps) {
  const { self, can: allowed } = usePortal();
  const [chosen, setScope] = useState<"mine" | "all" | null>(null);
  // Signed-in people start on their own groups; the choice waits until we know who they are.
  const scope = chosen ?? (self ? "mine" : "all");
  const [text, setText] = useState("");
  const [creating, setCreating] = useState(false);
  const titleId = useId();
  const mine = scope === "mine" && !!self;
  const groups = usePortalQuery((a) => a.listGroups({ member: mine }), [mine]);
  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (groups.data ?? []).filter((g) => !q || `${g.title} ${g.summary ?? ""} ${(g.tags ?? []).join(" ")}`.toLowerCase().includes(q));
  }, [groups.data, text]);
  const paged = usePaged(shown, 12, "Group pages", `${scope}:${text}`);

  const create = allowed("groups:create") ? (
    <button type="button" className="rgl-button rgl-button--primary" onClick={() => setCreating(true)}>
      <CapIcon>
        <Plus size={16} aria-hidden="true" />
      </CapIcon>
      <span className="rgl-trim">Create group</span>
    </button>
  ) : null;
  return (
    <section
      className={["rgl-groups", className].filter(Boolean).join(" ")}
      aria-label={title ? undefined : "Groups"}
      aria-labelledby={title ? titleId : undefined}
    >
      {title ? <PageHeader id={titleId} title={title} count={groups.data ? shown.length : undefined} actions={create} /> : null}
      {self === undefined ? (
        // Until we know who is looking, the tool bar's shape (toggle, Create group) is unknown: one placeholder, replaced
        // whole, so nothing moves when the bar arrives.
        <div key="wait" className="rgl-groups__grid" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} shape="rect" height="14rem" />
          ))}
        </div>
      ) : (
        <Fragment key="list">
          <div className="rgl-groups__toolbar">
            {self ? (
              <SegmentedControl
                label="Show"
                hideLabel
                options={[
                  { value: "mine", label: "My groups" },
                  { value: "all", label: "All groups" },
                ]}
                value={scope}
                onChange={setScope}
              />
            ) : null}
            <SearchBox className="rgl-groups__search" label="Search groups" value={text} onChange={setText} placeholder="Search groups" />
            {title ? null : create}
          </div>
          {groups.error ? <Notice kind="error">{groups.error}</Notice> : null}
          {groups.loading && !groups.data ? (
            <div className="rgl-groups__grid" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} shape="rect" height="14rem" />
              ))}
            </div>
          ) : shown.length ? (
            <>
              <ul className="rgl-groups__grid">
                {paged.items.map((g) => (
                  <li key={g.id}>
                    <GroupCard group={g} href={groupHref?.(g)} onOpen={onOpenGroup ? () => onOpenGroup(g) : undefined} headingLevel={headingLevel} />
                  </li>
                ))}
              </ul>
              {paged.pagination}
            </>
          ) : (
            <EmptyState
              icon={<Users size={28} />}
              heading={text ? "No groups match" : mine ? "You aren't in any groups" : "No groups yet"}
              headingLevel={headingLevel}
              action={
                mine && !text ? (
                  <button type="button" className="rgl-button" onClick={() => setScope("all")}>
                    Browse all groups
                  </button>
                ) : undefined
              }
            ></EmptyState>
          )}
        </Fragment>
      )}
      <GroupFormDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(g) => {
          setScope("mine");
          onCreated?.(g);
        }}
      />
    </section>
  );
}

export interface GroupFormDialogProps {
  open: boolean;
  onClose: () => void;
  /** Edit this group; leave out to create one. */
  group?: PortalGroup;
  onSaved?: (group: PortalGroup) => void;
}

/** Create a group, or change one's name, summary, description, who can find it and how people join. */
export function GroupFormDialog({ open, onClose, group, onSaved }: GroupFormDialogProps) {
  const { adapter, changed, refresh } = usePortal();
  const blank: NewGroup = { title: "", summary: "", description: "", access: "org", join: "invite" };
  const [form, setForm] = useState<NewGroup>(blank);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const accessName = useId();
  const joinName = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    setForm(group ? { title: group.title, summary: group.summary ?? "", description: group.description ?? "", access: group.access, join: group.join } : blank);
    setError(null);
    setTouched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when opened
  }, [open, group?.id]);

  const set = <K extends keyof NewGroup>(k: K, v: NewGroup[K]) => setForm((f) => ({ ...f, [k]: v }));
  const titleMissing = !form.title.trim();

  const save = async () => {
    setTouched(true);
    if (titleMissing) throw new Error("missing title");
    setError(null);
    try {
      const clean: NewGroup = {
        ...form,
        title: form.title.trim(),
        summary: form.summary?.trim() || undefined,
        description: form.description?.trim() || undefined,
      };
      const saved = group ? await adapter.updateGroup(group.id, clean) : await adapter.createGroup(clean);
      changed();
      if (!group) refresh();
      onSaved?.(saved);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };

  const accessHints: Record<Access, string> = {
    private: "Only its members can find it.",
    org: "Anyone signed in to the organization can find it.",
    public: "Anyone can find it, signed in or not.",
  };
  const joinHints: Record<JoinPolicy, string> = {
    invite: "Its owner and managers add people.",
    open: "Anyone who can find it can join.",
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={group ? "Group settings" : "Create group"}
      footer={<FormActions onCancel={onClose} onSave={save} saveLabel={group ? "Save" : "Create group"} />}
    >
      <form
        className="rgl-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(() => undefined);
        }}
      >
        <TextField
          label="Name"
          value={form.title}
          onChange={(v) => set("title", v)}
          required
          onBlur={() => setTouched(true)}
          status={touched && titleMissing ? "invalid" : undefined}
          message={touched && titleMissing ? "Give the group a name." : undefined}
        />
        <TextField label="Summary" value={form.summary ?? ""} onChange={(v) => set("summary", v)} />
        <div className="rgl-field rgl-field--block">
          <label htmlFor={descId}>Description</label>
          <textarea id={descId} className="rgl-textarea" rows={3} value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} />
        </div>
        <fieldset className="rgl-form__choices">
          <legend className="rgl-form__legend">Who can find it</legend>
          {(["private", "org", "public"] as Access[]).map((a) => (
            <label key={a} className={`rgl-choice rgl-choice--compact${form.access === a ? " rgl-choice--on" : ""}`}>
              <input type="radio" name={accessName} checked={form.access === a} onChange={() => set("access", a)} />
              <span className="rgl-choice__text">
                <span className="rgl-choice__label">{accessLabel(a, "group")}</span>
                <span className="rgl-choice__hint">{accessHints[a]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="rgl-form__choices">
          <legend className="rgl-form__legend">How people join</legend>
          {(["invite", "open"] as JoinPolicy[]).map((j) => (
            <label key={j} className={`rgl-choice rgl-choice--compact${form.join === j ? " rgl-choice--on" : ""}`}>
              <input type="radio" name={joinName} checked={form.join === j} onChange={() => set("join", j)} />
              <span className="rgl-choice__text">
                <span className="rgl-choice__label">{j === "invite" ? "By invitation" : "Anyone can join"}</span>
                <span className="rgl-choice__hint">{joinHints[j]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {error ? <Notice kind="error">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}

export interface GroupMembersProps {
  groupId: string;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

const GROUP_ROLE_LABEL = { owner: "Owner", manager: "Manager", member: "Member" } as const;

/**
 * A group's members. Its owner and managers can add organization members, make someone a manager, and remove people.
 * Anyone in it can leave (except the owner).
 */
export function GroupMembers({ groupId, headingLevel = 3, className }: GroupMembersProps) {
  const { adapter, self, changed, refresh } = usePortal();
  const group = usePortalQuery((a) => a.getGroup(groupId), [groupId]);
  const members = usePortalQuery((a) => a.groupMembers(groupId), [groupId]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<GroupMember | null>(null);
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const page = usePaged(members.data ?? [], 20, "Member pages", groupId);

  const manage = !!group.data && canManageGroup(self, group.data, members.data);
  const isMember = !!self && !!members.data?.some((m) => m.user.id === self.id);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!group.loading && !group.data) return <Notice kind="error">That group doesn't exist or isn't shared with you.</Notice>;

  return (
    <section className={["rgl-members", className].filter(Boolean).join(" ")} aria-labelledby={`${groupId}-members`}>
      <div className="rgl-members__head">
        <H id={`${groupId}-members`} className="rgl-members__title">
          Members{members.data ? <span className="rgl-members__count"> ({members.data.length})</span> : null}
        </H>
        <div className="rgl-members__actions">
          {manage ? (
            <button type="button" className="rgl-button" onClick={() => setAdding(true)}>
              <CapIcon>
                <UserPlus size={16} aria-hidden="true" />
              </CapIcon>
              <span className="rgl-trim">Add members</span>
            </button>
          ) : null}
          {group.data && self && !isMember && group.data.join === "open" && can(self, "groups:join") ? (
            <ActionButton kind="primary" onClick={() => run(() => adapter.joinGroup(groupId).then(refresh))} busyLabel="Joining">
              Join group
            </ActionButton>
          ) : null}
          {group.data && self && isMember && group.data.owner !== self.id ? (
            <ActionButton onClick={() => run(() => adapter.leaveGroup(groupId).then(refresh))} busyLabel="Leaving">
              Leave group
            </ActionButton>
          ) : null}
        </div>
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {members.loading && !members.data ? (
        <Skeleton lines={3} />
      ) : (
        <>
          <ul className="rgl-people">
            {page.items.map((m) => {
              const name = m.user.name ?? m.user.email ?? "Unnamed member";
              const editable = manage && m.role !== "owner" && m.user.id !== self?.id;
              return (
                <li key={m.user.id} className="rgl-people__row">
                  <Avatar name={name} src={m.user.imageUrl} size="sm" decorative />
                  <span className="rgl-people__name">
                    {name}
                    {m.user.id === self?.id ? <span className="rgl-muted"> (you)</span> : null}
                  </span>
                  <span className="rgl-people__role">{GROUP_ROLE_LABEL[m.role]}</span>
                  {editable ? (
                    <Dropdown
                      label={`Change ${name}`}
                      trigger={<MoreHorizontal size={18} aria-hidden="true" />}
                      items={[
                        m.role === "member"
                          ? { label: "Make manager", onSelect: () => void run(() => adapter.setGroupMemberRole(groupId, m.user.id, "manager")) }
                          : { label: "Make member", onSelect: () => void run(() => adapter.setGroupMemberRole(groupId, m.user.id, "member")) },
                        { label: "Remove from group", onSelect: () => setRemoving(m) },
                      ]}
                    />
                  ) : (
                    <span className="rgl-people__spacer" aria-hidden="true" />
                  )}
                </li>
              );
            })}
          </ul>
          {page.pagination}
        </>
      )}
      <AddMembersDialog open={adding} onClose={() => setAdding(false)} groupId={groupId} existing={members.data ?? []} />
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        kind="danger"
        heading={`Remove ${removing?.user.name ?? removing?.user.email ?? "this member"}?`}
        confirmLabel="Remove"
        onConfirm={() => run(() => adapter.removeGroupMember(groupId, removing!.user.id))}
      >
        They lose access to items shared only with this group.
      </ConfirmDialog>
    </section>
  );
}

function AddMembersDialog({ open, onClose, groupId, existing }: { open: boolean; onClose: () => void; groupId: string; existing: GroupMember[] }) {
  const { adapter, changed } = usePortal();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const users = usePortalQuery((a) => (open ? a.listUsers({ query, status: "active" }) : Promise.resolve([])), [open, query]);

  useEffect(() => {
    if (open) {
      setPicked([]);
      setQuery("");
      setError(null);
    }
  }, [open]);

  const options = (users.data ?? []).filter((u) => !existing.some((m) => m.user.id === u.id) && !picked.some((p) => p.id === u.id));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading="Add members"
      footer={
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            Cancel
          </button>
          <ActionButton
            kind="primary"
            disabled={!picked.length}
            busyLabel="Adding"
            onClick={async () => {
              setError(null);
              try {
                await adapter.addGroupMembers(
                  groupId,
                  picked.map((p) => p.id),
                );
                changed();
                onClose();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
                throw e;
              }
            }}
          >
            {picked.length > 1 ? `Add ${picked.length} people` : "Add"}
          </ActionButton>
        </>
      }
    >
      <Combobox
        label="Find people in the organization"
        placeholder="Name or email"
        query={query}
        onQueryChange={setQuery}
        options={options.map((u) => ({ key: u.id, title: u.name ?? u.email ?? u.id, detail: u.name ? u.email : undefined }))}
        onChoose={(i) => {
          const u = options[i];
          if (u) setPicked((p) => [...p, { id: u.id, name: u.name ?? u.email ?? u.id }]);
          setQuery("");
        }}
        emptyText={users.loading ? "Searching…" : "Nobody else matches."}
      />
      {picked.length ? (
        <ul className="rgl-members__picked" aria-label="To add">
          {picked.map((p) => (
            <li key={p.id}>
              <Chip onRemove={() => setPicked((list) => list.filter((x) => x.id !== p.id))} removeLabel={p.name}>
                {p.name}
              </Chip>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Dialog>
  );
}
