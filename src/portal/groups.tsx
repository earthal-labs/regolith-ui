import { RadioGroup } from "../ui/Choice";
import { MoreHorizontal, Plus, UserPlus, Users } from "lucide-react";
import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { DatasetCard } from "../discovery/DatasetCard";
import { Notice } from "../layout/feedback";
import { PageHeader } from "../layout/PageHeader";
import { ActionButton } from "../ui/ActionButton";
import { Avatar } from "../ui/Avatar";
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
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";
import type { MessageKey } from "../i18n/messages";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface GroupCardProps {
  /** The group to show. */
  group: PortalGroup;
  /** Where the card goes. Checked with `safeHref`. */
  href?: string;
  /** Called when the card is opened. */
  onOpen?: () => void;
  /** A card in a grid (default) or a row in a list. */
  layout?: "grid" | "list";
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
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
  /** Called with a group when its card is opened. */
  onOpenGroup?: (group: PortalGroup) => void;
  /** Called with a group made with the Create group button. */
  onCreated?: (group: PortalGroup) => void;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4;
  /** The page's own title ("Groups"): shown as the page heading (h1), with the count and Create group beside it. */
  title?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The groups someone can see: My groups or all groups, a search, and a Create
 * group button for roles that may create one. Groups the person can't see are never listed or counted.
 */
export function GroupsBrowser({ groupHref, onOpenGroup, onCreated, headingLevel = 3, title, className }: GroupsBrowserProps) {
  const t = useT();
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
  const paged = usePaged(shown, 12, t("portal.groups.groupPages"), `${scope}:${text}`);

  const create = allowed("groups:create") ? (
    <Button variant="primary" onClick={() => setCreating(true)} icon={<Plus size={16} aria-hidden="true" />}>
      {t("portal.groups.createGroup")}
    </Button>
  ) : null;
  return (
    <section
      className={["rgl-groups", className].filter(Boolean).join(" ")}
      aria-label={title ? undefined : t("app.groups")}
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
                label={t("portal.groups.show")}
                hideLabel
                options={[
                  { value: "mine", label: t("portal.groups.myGroups") },
                  { value: "all", label: t("portal.groups.allGroups") },
                ]}
                value={scope}
                onChange={setScope}
              />
            ) : null}
            <SearchBox
              size="lg"
              className="rgl-groups__search"
              label={t("portal.groups.searchGroups")}
              value={text}
              onChange={setText}
              placeholder={t("portal.groups.searchGroups")}
            />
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
              heading={text ? t("portal.groups.noGroupsMatch") : mine ? t("portal.groups.youArentInAny") : t("portal.groups.noGroupsYet")}
              headingLevel={headingLevel}
              action={mine && !text ? <Button onClick={() => setScope("all")}>{t("portal.groups.browseAllGroups")}</Button> : undefined}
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
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** Edit this group; leave out to create one. */
  group?: PortalGroup;
  /** Called with the group once it is saved. */
  onSaved?: (group: PortalGroup) => void;
}

/** Create a group, or change one's name, summary, description, who can find it and how people join. */
export function GroupFormDialog({ open, onClose, group, onSaved }: GroupFormDialogProps) {
  const t = useT();
  const { adapter, changed, refresh } = usePortal();
  const blank: NewGroup = { title: "", summary: "", description: "", access: "org", join: "invite" };
  const [form, setForm] = useState<NewGroup>(blank);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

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
    private: t("portal.groups.onlyItsMembersCan"),
    org: t("portal.groups.anyoneSignedInTo"),
    public: t("portal.groups.anyoneCanFindIt"),
  };
  const joinHints: Record<JoinPolicy, string> = {
    invite: t("portal.groups.itsOwnerAndManagers"),
    open: t("portal.groups.anyoneWhoCanFind"),
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={group ? t("portal.groups.groupSettings") : t("portal.groups.createGroup")}
      footer={<FormActions onCancel={onClose} onSave={save} saveLabel={group ? t("form.save") : t("portal.groups.createGroup")} />}
    >
      <form
        className="rgl-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(() => undefined);
        }}
      >
        <TextField
          label={t("catalog.sortName")}
          value={form.title}
          onChange={(v) => set("title", v)}
          required
          onBlur={() => setTouched(true)}
          status={touched && titleMissing ? "invalid" : undefined}
          message={touched && titleMissing ? t("portal.groups.giveTheGroupA") : undefined}
        />
        <TextField label={t("app.summary")} value={form.summary ?? ""} onChange={(v) => set("summary", v)} />
        <TextField label={t("fields.description")} multiline value={form.description ?? ""} onChange={(v) => set("description", v)} />
        <RadioGroup
          variant="cards"
          size="sm"
          label={t("portal.groups.whoCanFindIt")}
          value={form.access}
          onChange={(a) => set("access", a)}
          options={(["private", "org", "public"] as Access[]).map((a) => ({ value: a, label: accessLabel(a, "group", t), description: accessHints[a] }))}
        />
        <RadioGroup
          variant="cards"
          size="sm"
          label={t("portal.groups.howPeopleJoin")}
          value={form.join}
          onChange={(j) => set("join", j)}
          options={(["invite", "open"] as JoinPolicy[]).map((j) => ({
            value: j,
            label: j === "invite" ? t("portal.GroupPage.byInvitation") : t("portal.GroupPage.anyoneCanJoin"),
            description: joinHints[j],
          }))}
        />
        {error ? <Notice kind="error">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}

export interface GroupMembersProps {
  /** The group whose members to list. */
  groupId: string;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const GROUP_ROLE_LABEL: Record<"owner" | "manager" | "member", MessageKey> = {
  owner: "item.owner",
  manager: "portal.groups.manager",
  member: "portal.groups.member",
};

/**
 * A group's members. Its owner and managers can add organization members, make someone a manager, and remove people.
 * Anyone in it can leave (except the owner).
 */
export function GroupMembers({ groupId, headingLevel = 3, className }: GroupMembersProps) {
  const t = useT();
  const { adapter, self, changed, refresh } = usePortal();
  const group = usePortalQuery((a) => a.getGroup(groupId), [groupId]);
  const members = usePortalQuery((a) => a.groupMembers(groupId), [groupId]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<GroupMember | null>(null);
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const page = usePaged(members.data ?? [], 20, t("portal.groups.memberPages"), groupId);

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

  if (!group.loading && !group.data) return <Notice kind="error">{t("portal.groups.thatGroupDoesntExist")}</Notice>;

  return (
    <section className={["rgl-members", className].filter(Boolean).join(" ")} aria-labelledby={`${groupId}-members`}>
      <div className="rgl-members__head">
        <H id={`${groupId}-members`} className="rgl-members__title">
          {t("portal.organization.members")}
          {members.data ? <span className="rgl-members__count"> ({members.data.length})</span> : null}
        </H>
        <div className="rgl-members__actions">
          {manage ? (
            <Button onClick={() => setAdding(true)} icon={<UserPlus size={16} aria-hidden="true" />}>
              {t("portal.groups.addMembers")}
            </Button>
          ) : null}
          {group.data && self && !isMember && group.data.join === "open" && can(self, "groups:join") ? (
            <ActionButton kind="primary" onClick={() => run(() => adapter.joinGroup(groupId).then(refresh))} busyLabel={t("portal.access.joining")}>
              {t("portal.groups.joinGroup")}
            </ActionButton>
          ) : null}
          {group.data && self && isMember && group.data.owner !== self.id ? (
            <ActionButton onClick={() => run(() => adapter.leaveGroup(groupId).then(refresh))} busyLabel={t("portal.groups.leaving")}>
              {t("portal.groups.leaveGroup")}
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
              const name = m.user.name ?? m.user.email ?? t("portal.groups.unnamedMember");
              const editable = manage && m.role !== "owner" && m.user.id !== self?.id;
              return (
                <li key={m.user.id} className="rgl-people__row">
                  <Avatar name={name} src={m.user.imageUrl} size="sm" decorative />
                  <span className="rgl-people__name">
                    {name}
                    {m.user.id === self?.id ? <span className="rgl-muted"> {t("portal.you")}</span> : null}
                  </span>
                  <span className="rgl-people__role">{t(GROUP_ROLE_LABEL[m.role])}</span>
                  {editable ? (
                    <Dropdown
                      label={t("portal.groups.change", { name })}
                      trigger={<MoreHorizontal size={18} aria-hidden="true" />}
                      items={[
                        m.role === "member"
                          ? { label: t("portal.groups.makeManager"), onSelect: () => void run(() => adapter.setGroupMemberRole(groupId, m.user.id, "manager")) }
                          : { label: t("portal.groups.makeMember"), onSelect: () => void run(() => adapter.setGroupMemberRole(groupId, m.user.id, "member")) },
                        { label: t("portal.groups.removeFromGroup"), onSelect: () => setRemoving(m) },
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
        heading={t("portal.groups.remove", { removing: removing?.user.name ?? removing?.user.email ?? t("portal.thisMember") })}
        confirmLabel={t("portal.site.remove")}
        onConfirm={() => run(() => adapter.removeGroupMember(groupId, removing!.user.id))}
      >
        {t("portal.groups.theyLoseAccessTo")}
      </ConfirmDialog>
    </section>
  );
}

function AddMembersDialog({ open, onClose, groupId, existing }: { open: boolean; onClose: () => void; groupId: string; existing: GroupMember[] }) {
  const t = useT();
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
      heading={t("portal.groups.addMembers")}
      footer={
        <>
          <Button onClick={onClose}>{t("ui.cancel")}</Button>
          <ActionButton
            kind="primary"
            disabled={!picked.length}
            busyLabel={t("portal.groups.adding")}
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
            {picked.length > 1 ? t("portal.groups.addPeople", { n: picked.length }) : t("webmap.addData.add")}
          </ActionButton>
        </>
      }
    >
      <Combobox
        label={t("portal.groups.findPeopleInThe")}
        placeholder={t("portal.groups.nameOrEmail")}
        query={query}
        onQueryChange={setQuery}
        options={options.map((u) => ({ key: u.id, title: u.name ?? u.email ?? u.id, detail: u.name ? u.email : undefined }))}
        onChoose={(i) => {
          const u = options[i];
          if (u) setPicked((p) => [...p, { id: u.id, name: u.name ?? u.email ?? u.id }]);
          setQuery("");
        }}
        emptyText={users.loading ? t("places.searching") : t("portal.groups.nobodyElseMatches")}
      />
      {picked.length ? (
        <ul className="rgl-members__picked" aria-label={t("portal.groups.toAdd")}>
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
