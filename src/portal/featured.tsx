import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { CollectionCard } from "../discovery/DatasetCard";
import { Notice } from "../layout/feedback";
import { FormActions } from "../ui/FormActions";
import { Combobox } from "../ui/Combobox";
import { EmptyState, Skeleton } from "../ui/Skeleton";
import { GroupCard } from "./groups";
import { featuredItems, HomeFields, homeImageOk } from "./home";
import { HomePreview } from "./homePreview";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { FeaturedContent as Featured, HomeContent, PortalGroup } from "./types";
import type { PortolanCollection } from "../catalog/types";
import { IconButton } from "../ui/Button";
import { useT } from "../i18n/I18n";

export interface FeaturedContentProps {
  /** Opens a featured dataset. */
  onOpenItem: (collection: PortolanCollection) => void;
  /** Opens a featured group. Leave out to hide featured groups. */
  onOpenGroup?: (group: PortalGroup) => void;
  /** Heading level of the row titles; cards go one below. Default 2. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The home page's featured datasets and groups, chosen by an administrator (FeaturedEditor). Renders nothing when
 * nothing is featured. Only items and groups everyone can see are ever featured.
 */
export function FeaturedContent({ onOpenItem, onOpenGroup, headingLevel = 2, className }: FeaturedContentProps) {
  const t = useT();
  const { getCollection } = usePortolan();
  const featured = usePortalQuery((a) => a.getFeatured(), []);
  const groups = usePortalQuery((a) => (onOpenGroup && featured.data?.groups.length ? a.listGroups() : Promise.resolve([])), [featured.data, !!onOpenGroup]);
  const items = featuredItems(featured.data)
    .map((id) => getCollection(id))
    .filter((c): c is PortolanCollection => !!c);
  const shownGroups = (featured.data?.groups ?? []).map((id) => groups.data?.find((g) => g.id === id)).filter((g): g is PortalGroup => !!g);
  const H = `h${headingLevel}` as "h2" | "h3";
  const card = (headingLevel + 1) as 3 | 4;
  if (!items.length && !shownGroups.length) return null;
  return (
    <div className={["rgl-featured", className].filter(Boolean).join(" ")}>
      {items.length ? (
        <section className="rgl-featured__row" aria-labelledby="rgl-featured-items">
          <H id="rgl-featured-items" className="rgl-featured__title">
            {t("home.featured")}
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
            {t("portal.site.featuredGroups")}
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
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3;
  /** What Home says until an administrator writes their own, for the preview (CatalogPortalApp `homeDefaults`). */
  homeDefaults?: HomeContent;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * Pick and order the home page's featured datasets and groups (needs "portal:configure"). Offers only what everyone
 * can see: public datasets and public groups.
 */
export function FeaturedEditor({ headingLevel = 2, homeDefaults, className }: FeaturedEditorProps) {
  const t = useT();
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
        {t("portal.site.homePage")}
      </H>
      <div className="rgl-homeedit__cols">
        <HomeFields value={draft.home ?? {}} onChange={(home) => setDraft((d) => ({ ...d, home }))} headingLevel={(headingLevel + 1) as 3 | 4} />
        <HomePreview home={draft.home ?? {}} defaults={homeDefaults} />
      </div>
      <FeaturedPicks value={draft} onChange={setDraft} headingLevel={(headingLevel + 1) as 3 | 4} />
      {error ? <Notice kind="error">{error}</Notice> : null}
      <FormActions
        className="rgl-featurededit__actions"
        onCancel={() => featured.data && setDraft(featured.data)}
        cancelDisabled={!dirty}
        disabled={!dirty || (!!draft.home?.image?.trim() && !homeImageOk(draft.home.image.trim()))}
        onSave={async () => {
          setError(null);
          try {
            await adapter.setFeatured(draft);
            changed();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            throw e;
          }
        }}
      />
      {!featured.data?.items.length && !featured.data?.groups.length && !draft.items.length && !draft.groups.length ? (
        <EmptyState heading={t("portal.featured.nothingFeaturedYet")} headingLevel={(headingLevel + 1) as 3 | 4}>
          {t("portal.featured.theCatalogOpensStraight")}
        </EmptyState>
      ) : null}
    </section>
  );
}

export interface FeaturedPicksProps {
  /** The featured items and groups being edited. */
  value: Featured;
  /** Called with the new picks, or a function from the old ones to the new. */
  onChange: (next: Featured | ((d: Featured) => Featured)) => void;
  /** Heading level of "Featured datasets" and "Featured groups". Default 3. */
  headingLevel?: 3 | 4 | 5;
}

/** The featured groups, in order: move up or down, remove, or add one that everyone can see. Their items are what is featured. */
export function FeaturedPicks({ value: draft, onChange: setDraft, headingLevel = 3 }: FeaturedPicksProps): ReactElement {
  const t = useT();
  const groups = usePortalQuery((a) => a.listGroups(), []);
  const [groupQuery, setGroupQuery] = useState("");
  const groupTitle = (id: string) => groups.data?.find((g) => g.id === id)?.title ?? id;
  const groupOptions = (groups.data ?? [])
    .filter((g) => g.access === "public" && !draft.groups.includes(g.id) && g.title.toLowerCase().includes(groupQuery.trim().toLowerCase()))
    .slice(0, 20);
  const H2 = `h${headingLevel}` as "h3" | "h4" | "h5";
  return (
    <div className="rgl-featurededit__col">
      <H2 className="rgl-visually-hidden">{t("portal.site.featuredGroups")}</H2>
      {draft.groups.length ? (
        <ol className="rgl-picklist">
          {draft.groups.map((id, i) => (
            <li key={id} className="rgl-picklist__row">
              <span className="rgl-picklist__name">{groupTitle(id)}</span>
              <IconButton
                label={t("portal.featured.moveUp", { groupTitle: groupTitle(id) })}
                icon={<ArrowUp size={16} aria-hidden="true" />}
                disabled={i === 0}
                onClick={() => setDraft((d) => ({ ...d, groups: move(d.groups, i, i - 1) }))}
              />
              <IconButton
                label={t("portal.featured.moveDown", { groupTitle: groupTitle(id) })}
                icon={<ArrowDown size={16} aria-hidden="true" />}
                disabled={i === draft.groups.length - 1}
                onClick={() => setDraft((d) => ({ ...d, groups: move(d.groups, i, i + 1) }))}
              />
              <IconButton
                label={t("portal.featured.stopFeaturing", { groupTitle: groupTitle(id) })}
                icon={<X size={16} aria-hidden="true" />}
                onClick={() => setDraft((d) => ({ ...d, groups: d.groups.filter((x) => x !== id) }))}
              />
            </li>
          ))}
        </ol>
      ) : null}
      <Combobox
        label={t("portal.featured.addAGroup")}
        placeholder={t("portal.featured.searchPublicGroups")}
        query={groupQuery}
        onQueryChange={setGroupQuery}
        options={groupOptions.map((g) => ({ key: g.id, title: g.title }))}
        onChoose={(i) => {
          const g = groupOptions[i];
          if (g) setDraft((d) => ({ ...d, groups: [...d.groups, g.id] }));
          setGroupQuery("");
        }}
        emptyText={t("portal.featured.noOtherPublicGroups")}
      />
    </div>
  );
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  return next;
}
