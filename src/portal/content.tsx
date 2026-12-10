import { Building2, Globe2, Lock, Plus, Share2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { PortolanCollection } from "../catalog/types";
import { datasetFacts, freshnessLabel } from "../catalog/discovery";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { PageHeader } from "../layout/PageHeader";
import { ActionButton } from "../ui/ActionButton";
import { CapIcon } from "../ui/CapIcon";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { Dialog } from "../ui/Dialog";
import { SearchBox } from "../ui/SearchBox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import { ShareDialog } from "./ShareDialog";
import { accessLabel, can, shareLevels } from "./privileges";
import type { Access, ItemSharing } from "./types";

const ACCESS_ICON = { private: Lock, org: Building2, public: Globe2 } as const;

/** Who an item is shared with, in a few words: "Organization, 2 groups". */
export function sharingSummary(s: Pick<ItemSharing, "access" | "groups">): string {
  const groups = s.groups.length ? `${s.groups.length} group${s.groups.length === 1 ? "" : "s"}` : "";
  if (s.access === "private") return groups || "Owner only";
  return groups ? `${accessLabel(s.access)}, ${groups}` : accessLabel(s.access);
}

export interface MyContentProps {
  /** Opens an item's page. */
  onOpen?: (collection: PortolanCollection) => void;
  /** Shows an "Add data" button, e.g. a link to the Add Data wizard. Only for roles with "content:create". */
  addHref?: string;
  /** 1 when My content is the page itself (the portal's own page). Default 2. */
  headingLevel?: 1 | 2 | 3;
  className?: string;
}

/**
 * The signed-in person's items: who each is shared with, and Share for one or several at once. Administrators see
 * their own items here too; every item is reachable from its page.
 */
export function MyContent({ onOpen, addHref, headingLevel = 2, className }: MyContentProps) {
  const { self, can: allowed, version } = usePortal();
  const { getCollection, status } = usePortolan();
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
  const [picked, setPicked] = useState<string[]>([]);
  const [sharingOne, setSharingOne] = useState<PortolanCollection | null>(null);
  const [bulk, setBulk] = useState(false);
  const headId = useId();

  const rows = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (mine.data ?? [])
      .map((id) => ({ id, c: getCollection(id) }))
      .filter((r) => !q || (r.c?.title ?? r.id).toLowerCase().includes(q))
      .sort((a, b) => (a.c?.title ?? a.id).localeCompare(b.c?.title ?? b.id));
  }, [mine.data, text, getCollection]);
  useEffect(() => setPicked((p) => p.filter((id) => mine.data?.includes(id))), [mine.data]);

  if (!self) return null;
  const allPicked = rows.length > 0 && rows.every((r) => picked.includes(r.id));

  return (
    <section className={["rgl-content", className].filter(Boolean).join(" ")} aria-labelledby={headId}>
      <PageHeader
        id={headId}
        level={headingLevel}
        title="My content"
        count={mine.data?.length}
        actions={
          addHref && allowed("content:create") ? (
            <a className="rgl-button rgl-button--primary" href={addHref}>
              <CapIcon>
                <Plus size={16} aria-hidden="true" />
              </CapIcon>
              <span className="rgl-trim">Add data</span>
            </a>
          ) : null
        }
      />
      <div className="rgl-orgmembers__toolbar">
        <SearchBox label="Search my content" value={text} onChange={setText} placeholder="Search my content" />
        <button type="button" className="rgl-button" disabled={!picked.length} onClick={() => setBulk(true)}>
          <CapIcon>
            <Share2 size={16} aria-hidden="true" />
          </CapIcon>
          <span className="rgl-trim">{picked.length ? `Share ${picked.length} selected` : "Share selected"}</span>
        </button>
      </div>
      {mine.error ? <Notice kind="error">{mine.error}</Notice> : null}
      {mine.loading && !mine.data ? (
        <Skeleton lines={4} />
      ) : rows.length ? (
        <div className="rgl-orgmembers__scroll">
          <table className="rgl-orgmembers__table rgl-orgmembers__table--content">
            <thead>
              <tr>
                <th scope="col" className="rgl-content__pick">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allPicked}
                    onChange={(e) => setPicked(e.target.checked ? rows.map((r) => r.id) : [])}
                  />
                </th>
                <th scope="col">Title</th>
                <th scope="col">Shared with</th>
                <th scope="col">Updated</th>
                <th scope="col">
                  <span className="rgl-visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, c }) => {
                const s = sharing.data?.get(id);
                const Icon = s ? ACCESS_ICON[s.access] : null;
                const title = c?.title ?? id;
                return (
                  <tr key={id}>
                    <td className="rgl-content__pick">
                      <input
                        type="checkbox"
                        aria-label={`Select ${title}`}
                        checked={picked.includes(id)}
                        onChange={(e) => setPicked((p) => (e.target.checked ? [...p, id] : p.filter((x) => x !== id)))}
                      />
                    </td>
                    <th scope="row" className="rgl-content__title">
                      <span className="rgl-content__item">
                        {c ? (
                          <CollectionThumbnail className="rgl-content__thumb" collection={c} loading="lazy" />
                        ) : (
                          <span className="rgl-content__thumb" aria-hidden="true" />
                        )}
                        <span>
                          {c && onOpen ? (
                            <button type="button" className="rgl-linkbutton" onClick={() => onOpen(c)}>
                              {title}
                            </button>
                          ) : (
                            title
                          )}
                          {!c && status === "ready" ? <span className="rgl-muted"> (not in the catalog yet)</span> : null}
                        </span>
                      </span>
                    </th>
                    <td className="rgl-content__shared">
                      {s && Icon ? (
                        <span className="rgl-content__access">
                          <CapIcon>
                            <Icon size={14} aria-hidden="true" />
                          </CapIcon>
                          <span className="rgl-trim">{sharingSummary(s)}</span>
                        </span>
                      ) : sharing.loading ? (
                        <Skeleton width="6rem" />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="rgl-content__updated">{c ? freshnessLabel(datasetFacts(c)) : "—"}</td>
                    <td className="rgl-orgmembers__actions">
                      <button type="button" className="rgl-icon-button" aria-label={`Share ${title}`} onClick={() => c && setSharingOne(c)} disabled={!c}>
                        <Share2 size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState heading={text ? "Nothing matches" : "You haven't added anything yet"} headingLevel={(headingLevel + 1) as 3 | 4}>
          {text ? "Try another word." : allowed("content:create") ? "Datasets you add appear here." : "Your role can't add data. Ask an administrator."}
        </EmptyState>
      )}
      <ShareDialog open={!!sharingOne} onClose={() => setSharingOne(null)} itemId={sharingOne?.id ?? ""} itemTitle={sharingOne?.title} />
      <BulkShareDialog
        open={bulk}
        onClose={() => setBulk(false)}
        itemIds={picked}
        onDone={() => {
          setBulk(false);
          setPicked([]);
        }}
      />
    </section>
  );
}

export interface BulkShareDialogProps {
  open: boolean;
  onClose: () => void;
  itemIds: string[];
  onDone?: () => void;
}

/**
 * Share several items at once: set who can see them, and add groups. Groups they're already shared with stay, so a
 * bulk change never takes a share away by accident.
 */
export function BulkShareDialog({ open, onClose, itemIds, onDone }: BulkShareDialogProps) {
  const { adapter, self, changed } = usePortal();
  const groups = usePortalQuery((a) => (open && self ? a.listGroups({ member: true }) : Promise.resolve([])), [open, self?.id]);
  const [access, setAccess] = useState<Access | "keep">("keep");
  const [add, setAdd] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(0);
  const name = useId();
  useEffect(() => {
    if (!open) return;
    setAccess("keep");
    setAdd([]);
    setError(null);
    setDone(0);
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
      heading={`Share ${itemIds.length} item${itemIds.length === 1 ? "" : "s"}`}
      footer={
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            Cancel
          </button>
          <ActionButton kind="primary" onClick={apply} disabled={access === "keep" && !add.length} busyLabel={`Sharing ${done} of ${itemIds.length}`}>
            Share
          </ActionButton>
        </>
      }
    >
      <div className="rgl-share">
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
          ) : (
            <p className="rgl-muted">{groups.loading ? "Loading your groups…" : "You aren't in any groups yet."}</p>
          )}
        </fieldset>
        {access === "public" ? <Notice kind="warning">Anyone on the internet will be able to find, view and download them.</Notice> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
