import { Building2, FolderOpen, Globe2, Lock, Plus, Share2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { PortolanCollection } from "../catalog/types";
import { webMapOf } from "../catalog/webmap";
import { CollectionCard, DatasetCard } from "../discovery/DatasetCard";
import { SegmentedControl } from "../ui/SegmentedControl";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { PageHeader } from "../layout/PageHeader";
import { ActionButton } from "../ui/ActionButton";
import { CapIcon } from "../ui/CapIcon";
import { Dialog } from "../ui/Dialog";
import { usePaged } from "../ui/Pagination";
import { SearchBox } from "../ui/SearchBox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel, can, shareLevels } from "./privileges";
import type { Access, ItemSharing } from "./types";

const ACCESS_ICON = { private: Lock, org: Building2, public: Globe2 } as const;
/** Cards per page: four rows of three on a laptop. */
const CONTENT_PAGE = 12;

/** Who an item is shared with, in a few words: "Organization, 2 groups". */
export function sharingSummary(s: Pick<ItemSharing, "access" | "groups">): string {
  const groups = s.groups.length ? `${s.groups.length} group${s.groups.length === 1 ? "" : "s"}` : "";
  if (s.access === "private") return groups || "Owner only";
  return groups ? `${accessLabel(s.access)}, ${groups}` : accessLabel(s.access);
}

export interface MyContentProps {
  /** Opens an item's page. */
  onOpen?: (collection: PortolanCollection) => void;
  /** Link for an item's page, for new tabs. */
  itemHref?: (collection: PortolanCollection) => string;
  /** Shows an "Add content" button, e.g. a link to the Add Data wizard. Only for roles with "content:create". */
  addHref?: string;
  /** 1 when My content is the page itself (the portal's own page). Default 2. */
  headingLevel?: 1 | 2 | 3;
  className?: string;
}

/**
 * The signed-in person's items, laid out like the Groups page: My content or All content, a search, Add data at the top,
 * then the items as cards (or an empty state). Their own cards say who each is shared with; "Share several" shares a
 * few at once. Administrators see their own items here too; every item is reachable from its page.
 */
export function MyContent({ onOpen, itemHref, addHref, headingLevel = 2, className }: MyContentProps) {
  const { self, can: allowed, version } = usePortal();
  const { getCollection, collections, status } = usePortolan();
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const mine = usePortalQuery((a) => (self ? a.myItems() : Promise.resolve([])), [self?.id]);
  const sharing = usePortalQuery(
    async (a) => {
      const ids = mine.data ?? [];
      const all = await Promise.all(ids.map(async (id) => [id, await a.getSharing(id).catch(() => null)] as const));
      return new Map(all);
    },
    [mine.data, version],
  );
  const [text, setText] = useState("");
  const [bulk, setBulk] = useState(false);
  const headId = useId();
  const cardLevel = Math.min(headingLevel + 1, 4) as 2 | 3 | 4;

  // "All content" is everything this person can open, datasets and web maps, including what the catalog page leaves
  // unlisted (boundaries behind joined tables): this is where content is managed. The catalog already leaves out what
  // isn't shared with them.
  // Your content is the items you own, the web maps you saved, and the catalog's own maps when every layer in them is
  // yours: those have no owner of their own, so without this they showed only under All content.
  const mineIds = useMemo(() => {
    const own = new Set(mine.data ?? []);
    const out = new Set(own);
    for (const c of collections) {
      const record = webMapOf(c);
      if (!record || out.has(c.id)) continue;
      const layers = record.map.layers.map((l) => l.collection);
      if ((self && record.owner?.id === self.id) || (record.source === "catalog" && layers.length && layers.every((id) => own.has(id)))) out.add(c.id);
    }
    return [...out];
  }, [mine.data, collections, self]);
  const ids = useMemo(() => (scope === "mine" ? mineIds : collections.map((c) => c.id)), [scope, mineIds, collections]);
  const rows = useMemo(() => {
    const q = text.trim().toLowerCase();
    return ids
      .map((id) => ({ id, c: getCollection(id) }))
      .filter((r) => !q || `${r.c?.title ?? r.id} ${(r.c?.keywords ?? []).join(" ")}`.toLowerCase().includes(q))
      .sort((a, b) => (a.c?.title ?? a.id).localeCompare(b.c?.title ?? b.id));
  }, [ids, text, getCollection]);
  const paged = usePaged(rows, CONTENT_PAGE, "Content pages", `${scope}:${text}`);

  if (!self) return null;
  const loading = scope === "mine" ? mine.loading && !mine.data : status === "loading" && !collections.length;
  const owned = new Set(mine.data ?? []);
  const add =
    addHref && allowed("content:create") ? (
      <a className="rgl-button rgl-button--primary" href={addHref}>
        <CapIcon>
          <Plus size={16} aria-hidden="true" />
        </CapIcon>
        <span className="rgl-trim">Add content</span>
      </a>
    ) : null;

  return (
    <section className={["rgl-groups rgl-content", className].filter(Boolean).join(" ")} aria-labelledby={headId}>
      <PageHeader id={headId} level={headingLevel} title="My content" count={loading ? undefined : rows.length} actions={add} />
      <div className="rgl-groups__toolbar">
        <SegmentedControl
          label="Show"
          hideLabel
          options={[
            { value: "mine", label: "My content" },
            { value: "all", label: "All content" },
          ]}
          value={scope}
          onChange={setScope}
        />
        <SearchBox className="rgl-groups__search" label="Search content" value={text} onChange={setText} placeholder="Search content" />
        {scope === "mine" && (mine.data?.length ?? 0) > 1 ? (
          <button type="button" className="rgl-button" onClick={() => setBulk(true)}>
            <CapIcon>
              <Share2 size={16} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">Share several</span>
          </button>
        ) : null}
      </div>
      {mine.error ? <Notice kind="error">{mine.error}</Notice> : null}
      {loading ? (
        // The same skeleton cards as Datasets, so nothing jumps when the real ones arrive.
        <ul className="rgl-discover__grid rgl-discover__grid--grid" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="rgl-dcard rgl-dcard--grid rgl-dcard--skeleton">
              <Skeleton shape="rect" className="rgl-dcard__media" />
              <div className="rgl-dcard__body">
                <Skeleton width="40%" />
                <Skeleton lines={2} />
              </div>
            </li>
          ))}
        </ul>
      ) : rows.length ? (
        // The same cards as Datasets (CollectionCard), with who it is shared with as the badge on your own items.
        <>
          <ul className="rgl-discover__grid rgl-discover__grid--grid">
            {paged.items.map(({ id, c }) => {
              const s = owned.has(id) ? sharing.data?.get(id) : undefined;
              const Icon = s ? ACCESS_ICON[s.access] : null;
              const badge =
                s && Icon ? (
                  // One icon (padlock, building, globe); its words are for screen readers and the tooltip.
                  <span
                    className="rgl-badge rgl-content__access rgl-content__access--icon"
                    role="img"
                    aria-label={`Shared with: ${sharingSummary(s)}`}
                    title={sharingSummary(s)}
                  >
                    <Icon size={14} aria-hidden="true" />
                  </span>
                ) : undefined;
              return (
                <li key={id}>
                  {c ? (
                    <CollectionCard
                      collection={c}
                      layout="grid"
                      headingLevel={cardLevel}
                      href={itemHref?.(c)}
                      onOpen={onOpen ? () => onOpen(c) : undefined}
                      {...(badge ? { badge } : {})}
                    />
                  ) : (
                    <DatasetCard title={id} description="Not in the catalog yet: it appears once it is published." layout="grid" headingLevel={cardLevel} />
                  )}
                </li>
              );
            })}
          </ul>
          {paged.pagination}
        </>
      ) : (
        <EmptyState
          icon={<FolderOpen size={28} />}
          heading={text ? "Nothing matches" : scope === "mine" ? "You haven't added anything yet" : "Nothing here yet"}
          headingLevel={cardLevel}
          action={
            scope === "mine" && !text ? (
              <button type="button" className="rgl-button" onClick={() => setScope("all")}>
                Browse all content
              </button>
            ) : undefined
          }
        >
          {text
            ? "Try another word."
            : scope === "mine"
              ? allowed("content:create")
                ? "Datasets and maps you add appear here."
                : "Your role can't add data. Ask an administrator."
              : null}
        </EmptyState>
      )}
      <BulkShareDialog
        open={bulk}
        onClose={() => setBulk(false)}
        itemIds={[]}
        choices={(mine.data ?? []).map((id) => ({ id, title: getCollection(id)?.title ?? id }))}
        onDone={() => setBulk(false)}
      />
    </section>
  );
}

export interface BulkShareDialogProps {
  open: boolean;
  onClose: () => void;
  itemIds: string[];
  /** Let the person pick the items in the dialog, from these. `itemIds` are then the ones ticked at the start. */
  choices?: { id: string; title: string }[];
  onDone?: () => void;
}

/**
 * Share several items at once: set who can see them, and add groups. Groups they're already shared with stay, so a
 * bulk change never takes a share away by accident.
 */
export function BulkShareDialog({ open, onClose, itemIds: given, choices, onDone }: BulkShareDialogProps) {
  const [chosen, setChosen] = useState<string[]>(given);
  const { adapter, self, changed } = usePortal();
  const groups = usePortalQuery((a) => (open && self ? a.listGroups({ member: true }) : Promise.resolve([])), [open, self?.id]);
  const [access, setAccess] = useState<Access | "keep">("keep");
  const [add, setAdd] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(0);
  const name = useId();
  const itemIds = choices ? chosen : given;
  useEffect(() => {
    if (!open) return;
    setChosen(given);
    setAccess("keep");
    setAdd([]);
    setError(null);
    setDone(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when opened
  }, [open]);
  const levels = shareLevels(self);

  const apply = async () => {
    setError(null);
    setDone(0);
    const failed: string[] = [];
    for (const id of itemIds) {
      try {
        const now = await adapter.getSharing(id);
        if (!now) throw new Error("not shareable");
        await adapter.setSharing(id, { access: access === "keep" ? now.access : access, groups: [...new Set([...now.groups, ...add])] });
      } catch (e) {
        failed.push(`${id}: ${e instanceof Error ? e.message : String(e)}`);
      }
      setDone((d) => d + 1);
    }
    changed();
    if (failed.length) {
      setError(`${failed.length} of ${itemIds.length} couldn't be shared. ${failed.slice(0, 3).join(" ")}`);
      throw new Error("partial");
    }
    onDone?.();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading={choices ? "Share several items" : `Share ${itemIds.length} item${itemIds.length === 1 ? "" : "s"}`}
      footer={
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            Cancel
          </button>
          <ActionButton
            kind="primary"
            onClick={apply}
            disabled={!itemIds.length || (access === "keep" && !add.length)}
            busyLabel={`Sharing ${done} of ${itemIds.length}`}
          >
            Share
          </ActionButton>
        </>
      }
    >
      <div className="rgl-share">
        {choices ? (
          <fieldset className="rgl-share__groups">
            <legend className="rgl-share__legend">Items</legend>
            <ul className="rgl-share__grouplist">
              {choices.map((c) => (
                <li key={c.id}>
                  <label className="rgl-check">
                    <input
                      type="checkbox"
                      checked={chosen.includes(c.id)}
                      onChange={(e) => setChosen((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))}
                    />
                    {c.title}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : null}
        <fieldset className="rgl-share__levels">
          <legend className="rgl-share__legend">Who can see them</legend>
          {(["keep", "private", "org", "public"] as const).map((a) => {
            const ok = a === "keep" || levels.includes(a);
            return (
              <label key={a} className={`rgl-choice rgl-choice--compact${access === a ? " rgl-choice--on" : ""}${ok ? "" : " rgl-choice--off"}`}>
                <input type="radio" name={name} checked={access === a} disabled={!ok} onChange={() => setAccess(a)} />
                <span className="rgl-choice__text">
                  <span className="rgl-choice__label">{a === "keep" ? "Leave as it is" : accessLabel(a)}</span>
                  {ok ? null : <span className="rgl-choice__hint">Your role doesn't allow sharing this widely.</span>}
                </span>
              </label>
            );
          })}
        </fieldset>
        <fieldset className="rgl-share__groups" disabled={!can(self, "share:groups")}>
          <legend className="rgl-share__legend">Also share with groups</legend>
          {groups.data?.length ? (
            <ul className="rgl-share__grouplist">
              {groups.data.map((g) => (
                <li key={g.id}>
                  <label className="rgl-check">
                    <input
                      type="checkbox"
                      checked={add.includes(g.id)}
                      onChange={(e) => setAdd((p) => (e.target.checked ? [...p, g.id] : p.filter((x) => x !== g.id)))}
                    />
                    {g.title}
                  </label>
                </li>
              ))}
            </ul>
          ) : groups.loading ? (
            <Skeleton lines={2} />
          ) : (
            <p className="rgl-muted">You aren&rsquo;t in any groups yet.</p>
          )}
        </fieldset>
        {access === "public" ? <Notice kind="warning">Anyone on the internet will be able to find, view and download them.</Notice> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
