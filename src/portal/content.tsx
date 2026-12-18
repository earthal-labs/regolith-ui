import { Checkbox, CheckboxGroup, RadioGroup } from "../ui/Choice";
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
import { Dialog } from "../ui/Dialog";
import { usePaged } from "../ui/Pagination";
import { SearchBox } from "../ui/SearchBox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel, can, shareLevels } from "./privileges";
import type { Access, ItemSharing } from "./types";
import { Button, ButtonLink } from "../ui/Button";
import { safeHref } from "../catalog/url";
import { useT } from "../i18n/I18n";
import { english, type Translate } from "../i18n/core";

const ACCESS_ICON = { private: Lock, org: Building2, public: Globe2 } as const;
/** Cards per page: four rows of three on a laptop. */
const CONTENT_PAGE = 12;

/** Who an item is shared with, in a few words: "Organization, 2 groups". */
export function sharingSummary(s: Pick<ItemSharing, "access" | "groups">, t: Translate = english): string {
  const groups = s.groups.length ? `${s.groups.length} group${s.groups.length === 1 ? "" : "s"}` : "";
  if (s.access === "private") return groups || t("access.ownerOnly");
  return groups ? `${accessLabel(s.access, "item", t)}, ${groups}` : accessLabel(s.access, "item", t);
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
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The signed-in person's items, laid out like the Groups page: My content or All content, a search, Add data at the top,
 * then the items as cards (or an empty state). Their own cards say who each is shared with; "Share several" shares a
 * few at once. Administrators see their own items here too; every item is reachable from its page.
 */
export function MyContent({ onOpen, itemHref, addHref, headingLevel = 2, className }: MyContentProps) {
  const t = useT();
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
  const paged = usePaged(rows, CONTENT_PAGE, t("portal.content.contentPages"), `${scope}:${text}`);

  if (!self) return null;
  const loading = scope === "mine" ? mine.loading && !mine.data : status === "loading" && !collections.length;
  const owned = new Set(mine.data ?? []);
  const add =
    addHref && allowed("content:create") ? (
      <ButtonLink variant="primary" href={safeHref(addHref)} icon={<Plus size={16} aria-hidden="true" />}>
        {t("portal.content.addContent")}
      </ButtonLink>
    ) : null;

  return (
    <section className={["rgl-groups rgl-content", className].filter(Boolean).join(" ")} aria-labelledby={headId}>
      <PageHeader id={headId} level={headingLevel} title={t("site.myContent")} count={loading ? undefined : rows.length} actions={add} />
      <div className="rgl-groups__toolbar">
        <SegmentedControl
          label={t("portal.groups.show")}
          hideLabel
          options={[
            { value: "mine", label: t("site.myContent") },
            { value: "all", label: t("portal.content.allContent") },
          ]}
          value={scope}
          onChange={setScope}
        />
        <SearchBox
          size="lg"
          className="rgl-groups__search"
          label={t("portal.content.searchContent")}
          value={text}
          onChange={setText}
          placeholder={t("portal.content.searchContent")}
        />
        {scope === "mine" && (mine.data?.length ?? 0) > 1 ? (
          <Button onClick={() => setBulk(true)} icon={<Share2 size={16} aria-hidden="true" />}>
            {t("portal.content.shareSeveral")}
          </Button>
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
                    aria-label={t("portal.content.sharedWith", { sharingSummary: sharingSummary(s, t) })}
                    title={sharingSummary(s, t)}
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
                    <DatasetCard title={id} description={t("portal.content.notInTheCatalog")} layout="grid" headingLevel={cardLevel} />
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
          heading={
            text ? t("portal.activity.nothingMatches") : scope === "mine" ? t("portal.content.youHaventAddedAnything") : t("portal.content.nothingHereYet")
          }
          headingLevel={cardLevel}
          action={scope === "mine" && !text ? <Button onClick={() => setScope("all")}>{t("portal.content.browseAllContent")}</Button> : undefined}
        >
          {text
            ? t("portal.content.tryAnotherWord")
            : scope === "mine"
              ? allowed("content:create")
                ? t("portal.content.datasetsAndMapsYou")
                : t("portal.content.yourRoleCantAdd")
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
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close: Esc, the close button or Cancel. Set `open` to false in response. */
  onClose: () => void;
  /** The items to share. */
  itemIds: string[];
  /** Let the person pick the items in the dialog, from these. `itemIds` are then the ones ticked at the start. */
  choices?: { id: string; title: string }[];
  /** Called after the new sharing is saved. */
  onDone?: () => void;
}

/**
 * Share several items at once: set who can see them, and add groups. Groups they're already shared with stay, so a
 * bulk change never takes a share away by accident.
 */
export function BulkShareDialog({ open, onClose, itemIds: given, choices, onDone }: BulkShareDialogProps) {
  const t = useT();
  const [chosen, setChosen] = useState<string[]>(given);
  const { adapter, self, changed } = usePortal();
  const groups = usePortalQuery((a) => (open && self ? a.listGroups({ member: true }) : Promise.resolve([])), [open, self?.id]);
  const [access, setAccess] = useState<Access | "keep">("keep");
  const [add, setAdd] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(0);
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
        if (!now) throw new Error("not shareable"); // i18n: never shown; the item is only counted as failed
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
      heading={choices ? t("portal.content.shareSeveralItems") : t("portal.content.shareItems", { n: itemIds.length })}
      footer={
        <>
          <Button onClick={onClose}>{t("ui.cancel")}</Button>
          <ActionButton
            kind="primary"
            onClick={apply}
            disabled={!itemIds.length || (access === "keep" && !add.length)}
            busyLabel={t("portal.content.sharingOf", { done, total: itemIds.length })}
          >
            {t("app.share")}
          </ActionButton>
        </>
      }
    >
      <div className="rgl-share">
        {choices ? (
          <CheckboxGroup
            label={t("portal.content.items")}
            value={chosen}
            onChange={setChosen}
            options={choices.map((c) => ({ value: c.id, label: c.title }))}
          />
        ) : null}
        <RadioGroup
          variant="cards"
          size="sm"
          label={t("portal.content.whoCanSeeThem")}
          value={access}
          onChange={setAccess}
          options={(["keep", "private", "org", "public"] as const).map((a) => {
            const ok = a === "keep" || levels.includes(a);
            return {
              value: a,
              label: a === "keep" ? t("portal.content.leaveAsItIs") : accessLabel(a, "item", t),
              description: ok ? undefined : t("portal.ShareDialog.yourRoleDoesntAllow2"),
              disabled: !ok,
            };
          })}
        />
        <fieldset className="rgl-share__groups" disabled={!can(self, "share:groups")}>
          <legend className="rgl-share__legend">{t("portal.content.alsoShareWithGroups")}</legend>
          {groups.data?.length ? (
            <ul className="rgl-share__grouplist">
              {groups.data.map((g) => (
                <li key={g.id}>
                  <Checkbox label={g.title} checked={add.includes(g.id)} onChange={(on) => setAdd((p) => (on ? [...p, g.id] : p.filter((x) => x !== g.id)))} />
                </li>
              ))}
            </ul>
          ) : groups.loading ? (
            <Skeleton lines={2} />
          ) : (
            <p className="rgl-muted">{t("portal.content.youArentInAny")}</p>
          )}
        </fieldset>
        {access === "public" ? <Notice kind="warning">{t("portal.content.anyoneOnTheInternet")}</Notice> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
