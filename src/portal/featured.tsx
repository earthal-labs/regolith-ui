import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { CollectionCard } from "../discovery/DatasetCard";
import { Notice } from "../layout/feedback";
import { ActionButton } from "../ui/ActionButton";
import { Combobox } from "../ui/Combobox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { GroupCard } from "./groups";
import { HomeFields, homeImageOk } from "./home";
import { HomePreview } from "./homePreview";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { FeaturedContent as Featured, HomeContent, PortalGroup } from "./types";
import type { PortolanCollection } from "../catalog/types";

export interface FeaturedContentProps {
  /** Opens a featured dataset. */
  onOpenItem: (collection: PortolanCollection) => void;
  /** Opens a featured group. Leave out to hide featured groups. */
  onOpenGroup?: (group: PortalGroup) => void;
  /** Heading level of the row titles; cards go one below. Default 2. */
  headingLevel?: 2 | 3;
  className?: string;
}

/**
 * The home page's featured datasets and groups, chosen by an administrator (FeaturedEditor). Renders nothing when
 * nothing is featured. Only items and groups everyone can see are ever featured.
 */
export function FeaturedContent({ onOpenItem, onOpenGroup, headingLevel = 2, className }: FeaturedContentProps) {
  const { getCollection } = usePortolan();
  const featured = usePortalQuery((a) => a.getFeatured(), []);
  const groups = usePortalQuery((a) => (onOpenGroup && featured.data?.groups.length ? a.listGroups() : Promise.resolve([])), [featured.data, !!onOpenGroup]);
  const items = (featured.data?.items ?? []).map((id) => getCollection(id)).filter((c): c is PortolanCollection => !!c);
  const shownGroups = (featured.data?.groups ?? []).map((id) => groups.data?.find((g) => g.id === id)).filter((g): g is PortalGroup => !!g);
  const H = `h${headingLevel}` as "h2" | "h3";
  const card = (headingLevel + 1) as 3 | 4;
  if (!items.length && !shownGroups.length) return null;
  return (
    <div className={["rgl-featured", className].filter(Boolean).join(" ")}>
      {items.length ? (
        <section className="rgl-featured__row" aria-labelledby="rgl-featured-items">
          <H id="rgl-featured-items" className="rgl-featured__title">
            Featured datasets
          </H>
          <ul className="rgl-featured__grid">
            {items.map((c) => (
              <li key={c.id}>
                <CollectionCard collection={c} headingLevel={card} onOpen={() => onOpenItem(c)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {shownGroups.length && onOpenGroup ? (
        <section className="rgl-featured__row" aria-labelledby="rgl-featured-groups">
          <H id="rgl-featured-groups" className="rgl-featured__title">
            Featured groups
          </H>
          <ul className="rgl-featured__grid">
            {shownGroups.map((g) => (
              <li key={g.id}>
                <GroupCard group={g} headingLevel={card} onOpen={() => onOpenGroup(g)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export interface FeaturedEditorProps {
  headingLevel?: 2 | 3;
  /** What Home says until an administrator writes their own, for the preview (CatalogPortalApp `homeDefaults`). */
  homeDefaults?: HomeContent;
  className?: string;
}

/**
 * Pick and order the home page's featured datasets and groups (needs "portal:configure"). Offers only what everyone
 * can see: public datasets and public groups.
 */
export function FeaturedEditor({ headingLevel = 2, homeDefaults, className }: FeaturedEditorProps) {
  const { adapter, can, changed } = usePortal();
  const featured = usePortalQuery((a) => a.getFeatured(), []);
  const [draft, setDraft] = useState<Featured>({ items: [], groups: [] });
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (featured.data) setDraft(featured.data);
  }, [featured.data]);
  const dirty = !!featured.data && JSON.stringify(featured.data) !== JSON.stringify(draft);
  const H = `h${headingLevel}` as "h2" | "h3";

  if (!can("portal:configure")) return null;
  if (featured.loading && !featured.data) return <Skeleton lines={4} />;

  return (
    <section className={["rgl-featurededit", className].filter(Boolean).join(" ")} aria-labelledby="rgl-featured-edit">
      <H id="rgl-featured-edit" className="rgl-featurededit__title">
        Home page
      </H>
      <p className="rgl-muted">
        What everyone sees on the Home page, and the datasets and groups featured there and at the top of the catalog, in this order. Only ones everyone can see
        can be featured.
      </p>
      <div className="rgl-homeedit__cols">
        <HomeFields value={draft.home ?? {}} onChange={(home) => setDraft((d) => ({ ...d, home }))} headingLevel={(headingLevel + 1) as 3 | 4} />
        <HomePreview home={draft.home ?? {}} defaults={homeDefaults} />
      </div>
      <FeaturedPicks value={draft} onChange={setDraft} headingLevel={(headingLevel + 1) as 3 | 4} />
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="rgl-featurededit__actions">
        <button type="button" className="rgl-button" disabled={!dirty} onClick={() => featured.data && setDraft(featured.data)}>
          <span className="rgl-trim">Undo changes</span>
        </button>
        <ActionButton
          kind="primary"
          disabled={!dirty || (!!draft.home?.image?.trim() && !homeImageOk(draft.home.image.trim()))}
          busyLabel="Saving"
          onClick={async () => {
            setError(null);
            try {
              await adapter.setFeatured(draft);
              changed();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            }
          }}
        >
          Save home page
        </ActionButton>
      </div>
      {!featured.data?.items.length && !featured.data?.groups.length && !draft.items.length && !draft.groups.length ? (
        <EmptyState heading="Nothing featured yet" headingLevel={(headingLevel + 1) as 3 | 4}>
          The catalog opens straight on its search until you feature something.
        </EmptyState>
      ) : null}
    </section>
  );
}

export interface FeaturedPicksProps {
  value: Featured;
  onChange: (next: Featured | ((d: Featured) => Featured)) => void;
  /** Heading level of "Featured datasets" and "Featured groups". Default 3. */
  headingLevel?: 3 | 4;
}

/** The featured datasets and groups, in order: move up or down, remove, or add one that everyone can see. */
export function FeaturedPicks({ value: draft, onChange: setDraft, headingLevel = 3 }: FeaturedPicksProps): ReactElement {
  const { collections } = usePortolan();
  const groups = usePortalQuery((a) => a.listGroups(), []);
  // Public datasets: no sharing record (an ordinary catalog item) or shared with everyone.
  const ids = collections.map((c) => c.id).join("\n");
  const publicItems = usePortalQuery(
    async (a) => {
      const checks = await Promise.all(collections.map(async (c) => [c.id, await a.getSharing(c.id).catch(() => null)] as const));
      return checks.filter(([, s]) => !s || s.access === "public").map(([id]) => id);
    },
    [ids],
  );
  const [itemQuery, setItemQuery] = useState("");
  const [groupQuery, setGroupQuery] = useState("");
  const titleOf = useMemo(() => {
    const m = new Map(collections.map((c) => [c.id, c.title]));
    return (id: string) => m.get(id) ?? id;
  }, [collections]);
  const groupTitle = (id: string) => groups.data?.find((g) => g.id === id)?.title ?? id;
  const itemOptions = (publicItems.data ?? [])
    .filter((id) => !draft.items.includes(id) && titleOf(id).toLowerCase().includes(itemQuery.trim().toLowerCase()))
    .slice(0, 20);
  const groupOptions = (groups.data ?? [])
    .filter((g) => g.access === "public" && !draft.groups.includes(g.id) && g.title.toLowerCase().includes(groupQuery.trim().toLowerCase()))
    .slice(0, 20);
  const H2 = `h${headingLevel}` as "h3" | "h4";
  const list = (key: "items" | "groups", title: (id: string) => string, kind: string) =>
    draft[key].length ? (
      <ol className="rgl-picklist">
        {draft[key].map((id, i) => (
          <li key={id} className="rgl-picklist__row">
            <span className="rgl-picklist__name">{title(id)}</span>
            <button
              type="button"
              className="rgl-icon-button"
              aria-label={`Move ${title(id)} up`}
              disabled={i === 0}
              onClick={() => setDraft((d) => ({ ...d, [key]: move(d[key], i, i - 1) }))}
            >
              <ArrowUp size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rgl-icon-button"
              aria-label={`Move ${title(id)} down`}
              disabled={i === draft[key].length - 1}
              onClick={() => setDraft((d) => ({ ...d, [key]: move(d[key], i, i + 1) }))}
            >
              <ArrowDown size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="rgl-icon-button"
              aria-label={`Stop featuring ${title(id)}`}
              onClick={() => setDraft((d) => ({ ...d, [key]: d[key].filter((x) => x !== id) }))}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
    ) : (
      <p className="rgl-muted">No {kind} featured.</p>
    );
  return (
    <div className="rgl-featurededit__cols">
      <div className="rgl-featurededit__col">
        <H2 className="rgl-featurededit__subtitle">Featured datasets</H2>
        {list("items", titleOf, "datasets")}
        <Combobox
          label="Add a dataset"
          placeholder="Search public datasets"
          query={itemQuery}
          onQueryChange={setItemQuery}
          options={itemOptions.map((id) => ({ key: id, title: titleOf(id) }))}
          onChoose={(i) => {
            const id = itemOptions[i];
            if (id) setDraft((d) => ({ ...d, items: [...d.items, id] }));
            setItemQuery("");
          }}
          emptyText={publicItems.loading ? "Checking which datasets are public…" : "No other public datasets match."}
        />
      </div>
      <div className="rgl-featurededit__col">
        <H2 className="rgl-featurededit__subtitle">Featured groups</H2>
        {list("groups", groupTitle, "groups")}
        <Combobox
          label="Add a group"
          placeholder="Search public groups"
          query={groupQuery}
          onQueryChange={setGroupQuery}
          options={groupOptions.map((g) => ({ key: g.id, title: g.title }))}
          onChoose={(i) => {
            const g = groupOptions[i];
            if (g) setDraft((d) => ({ ...d, groups: [...d.groups, g.id] }));
            setGroupQuery("");
          }}
          emptyText="No other public groups match."
        />
      </div>
    </div>
  );
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  return next;
}
