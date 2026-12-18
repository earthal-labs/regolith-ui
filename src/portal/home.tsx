import { useEffect, useId, useState, type ReactElement } from "react";
import { safeHref } from "../catalog/url";
import { ButtonLink } from "../ui/Button";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { datasetFacts, facetOptions, freshnessLabel, isListed, kindLabel } from "../catalog/discovery";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { cardSummary } from "../discovery/DatasetCard";
import { catalogStats, HeroBackdrop, HeroSearch, HeroTopics } from "../discovery/HeroParts";
import { Clock, Database, Building2, Map as MapIcon } from "lucide-react";
import { isWebMap, webMapOf } from "../catalog/webmap";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import { TextField } from "../ui/TextField";
import { useStaticSite } from "./StaticSite";
import { useOptionalPortal } from "./PortalContext";
import type { FeaturedContent, HomeContent } from "./types";
import { useT } from "../i18n/I18n";

/** An image the home page may show: https, or a path on this site. Anything else is ignored. */
/**
 * What a site features: the items of its featured groups, in the groups' order, then any items an older site featured
 * on their own. Each once.
 */
export function featuredItems(featured: FeaturedContent | null | undefined): string[] {
  if (!featured) return [];
  const fromGroups = featured.groups.flatMap((g) => featured.groupItems?.[g] ?? []);
  return [...new Set([...fromGroups, ...featured.items])];
}

export function homeImageOk(src: string | undefined): boolean {
  return !!src && (/^https:\/\//i.test(src) || /^\.{0,2}\/(?!\/)/.test(src));
}

const HOME_CACHE = "regolith:home-text";

/** The title and tagline last seen, so a return visit shows them at once instead of a placeholder. Text only. */
function cachedHome(): HomeContent | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(HOME_CACHE);
    const v = raw ? (JSON.parse(raw) as HomeContent) : null;
    return v && typeof v === "object"
      ? { title: typeof v.title === "string" ? v.title : undefined, tagline: typeof v.tagline === "string" ? v.tagline : undefined }
      : null;
  } catch {
    return null;
  }
}

function rememberHome(home: HomeContent | undefined) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(HOME_CACHE, JSON.stringify({ title: home?.title, tagline: home?.tagline }));
  } catch {
    // Storage full or blocked: the next visit shows the placeholder instead.
  }
}

/** The home page's content, from the portal's featured record, with defaults from the catalog. */
function useHome(): { featured: FeaturedContent | null; loading: boolean; cached: HomeContent | null } {
  const fallback = useStaticSite();
  const portal = useOptionalPortal();
  const [state, setState] = useState<{ featured: FeaturedContent | null; loading: boolean }>({ featured: null, loading: !!portal });
  const [cached] = useState(() => (portal ? cachedHome() : null));
  const adapter = portal?.adapter;
  const version = portal?.version;
  useEffect(() => {
    if (!adapter) return setState({ featured: null, loading: false });
    let live = true;
    adapter
      .getFeatured()
      .then((f) => {
        rememberHome(f.home);
        if (live) setState({ featured: f, loading: false });
      })
      .catch(() => live && setState({ featured: null, loading: false }));
    return () => {
      live = false;
    };
  }, [adapter, version]);
  // No portal: Home's text and featured datasets come from the app's props or the catalog.
  if (!adapter) return { featured: fallback, loading: false, cached: null };
  return { ...state, cached };
}

/**
 * The title and tagline an administrator set for the home page (undefined where they kept the catalog's own), so the
 * Datasets hero can say the same thing as Home. While the portal answers, `loading` is true and the text is the one
 * last seen on this device, if any: never the defaults, which would flash and then change.
 */
export function useHomeText(defaults?: HomeContent): { title?: string; tagline?: string; loading: boolean } {
  const { featured, loading, cached } = useHome();
  if (loading) {
    return cached ? { title: cached.title || defaults?.title, tagline: cached.tagline || defaults?.tagline, loading: false } : { loading: true };
  }
  return {
    title: featured?.home?.title || defaults?.title || undefined,
    tagline: featured?.home?.tagline || defaults?.tagline || undefined,
    loading,
  };
}

export interface HomePageProps {
  /** Search from the home page: open the catalog with this query. Leave out to hide the search. */
  onSearch?: (query: string) => void;
  /** The catalog page ("Browse catalog"). */
  datasetsHref?: string;
  /** Open the catalog in the app instead of following the link. */
  onBrowse?: () => void;
  /** Unused: the home page no longer links the map (kept so older callers still compile). */
  mapHref?: string;
  /** Opens a featured dataset. */
  onOpenItem?: (collection: PortolanCollection) => void;
  /** Link for a featured dataset, for new tabs. */
  itemHref?: (collection: PortolanCollection) => string;
  /** Use these instead of the portal's saved home page (a fixed design, a preview). */
  content?: HomeContent;
  /** What a fresh install says until an administrator designs the page (title, tagline). Default: the catalog's own. */
  defaults?: HomeContent;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * A one-screen landing page: a big title and tagline over the organization's picture (or the default band), a dataset
 * search, buttons to the catalog and the map, and up to four featured datasets. Administrators design it on the
 * Organization page (FeaturedEditor), so the page itself looks the same for everyone. It fills the space under the site
 * bar and never scrolls: on short screens the featured row goes first.
 */
export function HomePage({ onSearch, datasetsHref, onBrowse, onOpenItem, itemHref, content, defaults, className }: HomePageProps): ReactElement {
  const t = useT();
  const { catalog, getCollection, collections, status } = usePortolan();
  // Until the catalog arrives, quiet bars hold the place of the tags and numbers so the page doesn't jump.
  const pending = status === "loading" && !collections.length;
  const { featured, loading, cached } = useHome();
  const [query, setQuery] = useState("");
  const searchId = useId();
  const home: HomeContent = content ?? featured?.home ?? {};
  // While the saved design loads, show what this device saw last, or quiet bars: never the defaults, which would flash.
  const waiting = !content && loading;
  const shownText: HomeContent = waiting ? (cached ?? {}) : home;
  // Words that come from the catalog wait for it, rather than showing a stand-in that then changes size.
  const catalogWait = !catalog && status === "loading";
  const title = waiting && !cached ? undefined : shownText.title || defaults?.title || (catalogWait ? undefined : catalog?.title || t("home.dataCatalog"));
  // While the headline waits, its placeholder holds the tagline's place too.
  const tagline = title === undefined ? undefined : shownText.tagline || defaults?.tagline || catalog?.description?.split(/(?<=\.)\s/)[0];
  const image = homeImageOk(home.image) ? home.image : undefined;
  const showSearch = home.search !== false && !!onSearch;
  const picks =
    home.featured === false
      ? []
      : featuredItems(featured)
          .map((id) => getCollection(id))
          .filter((c): c is PortolanCollection => !!c);
  const listed = collections.filter(isListed);
  // Nothing picked: the catalog's maps first (what a site shows off), then its datasets, so a home page is never bare.
  const fallback = [...listed.filter((c) => isWebMap(c)), ...listed.filter((c) => !isWebMap(c))];
  const tiles = (picks.length ? picks : home.featured === false ? [] : fallback).slice(0, 4);
  const topics = showSearch ? facetOptions(listed, "keyword").slice(0, 5) : [];
  // The newest three, beside the title on wide screens: what changed lately, one click away.
  const recent = listed
    .map((c) => ({ c, f: datasetFacts(c) }))
    .filter(({ f }) => f.updated || f.created)
    .sort((a, b) => Date.parse(b.f.updated ?? b.f.created!) - Date.parse(a.f.updated ?? a.f.created!))
    .slice(0, 3)
    .map(({ c, f }) => ({ c, when: freshnessLabel(f, undefined, t), summary: cardSummary(c) }));

  return (
    <div
      className={["rgl-home", image ? "rgl-home--image" : "", home.align === "center" ? "rgl-home--center" : "", className].filter(Boolean).join(" ")}
      aria-busy={loading || undefined}
    >
      <section className="rgl-hero rgl-home__hero" aria-labelledby={`${searchId}-title`}>
        {image ? <img className="rgl-home__image" src={image} alt="" /> : <HeroBackdrop />}
        <div className="rgl-home__inner">
          {title !== undefined ? (
            <h1 id={`${searchId}-title`} className="rgl-hero__title">
              {title}
            </h1>
          ) : (
            <>
              <h1 id={`${searchId}-title`} className="rgl-visually-hidden">
                {t("home.home")}
              </h1>
              <span className="rgl-hero__title rgl-hero__pending" style={{ inlineSize: "min(22rem, 70%)" }} aria-hidden="true" />
              <span className="rgl-hero__text rgl-hero__pending" style={{ inlineSize: "min(30rem, 90%)" }} aria-hidden="true" />
            </>
          )}
          {tagline ? <p className="rgl-hero__text">{tagline}</p> : null}
          {showSearch ? <HeroSearch value={query} onChange={setQuery} onSubmit={(q) => onSearch!(q)} /> : null}
          {topics.length ? (
            <HeroTopics topics={topics.map((t) => t.value)} onTopic={(t) => onSearch!(t)} />
          ) : showSearch && pending ? (
            <span className="rgl-hero__topics rgl-hero__pending rgl-hero__pending--topics" aria-hidden="true" />
          ) : null}
          <div className="rgl-home__buttons">
            {datasetsHref !== undefined || onBrowse ? (
              <ButtonLink
                variant="primary"
                href={safeHref(datasetsHref ?? "#")}
                onClick={
                  onBrowse
                    ? (e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        onBrowse();
                      }
                    : undefined
                }
              >
                {t("home.browseCatalog")}
              </ButtonLink>
            ) : null}
          </div>
        </div>
        {recent.length && home.align !== "center" ? (
          <aside className="rgl-home__recent" aria-labelledby={`${searchId}-recent`}>
            <h2 id={`${searchId}-recent`} className="rgl-home__recenttitle">
              {t("catalog.sortUpdated")}
            </h2>
            <ul className="rgl-home__recentlist">
              {recent.map(({ c, when, summary }) => (
                <li key={c.id}>
                  <a
                    className="rgl-home__recentrow"
                    href={safeHref(itemHref?.(c) ?? "#")}
                    onClick={
                      onOpenItem
                        ? (e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                            e.preventDefault();
                            onOpenItem(c);
                          }
                        : undefined
                    }
                  >
                    <CollectionThumbnail className="rgl-home__recentthumb" collection={c} loading="lazy" />
                    <span className="rgl-home__recenttext">
                      <span className="rgl-home__recentname">{c.title}</span>
                      {summary ? <span className="rgl-home__recentsummary">{summary}</span> : null}
                      <span className="rgl-home__recentwhen">
                        {kindLabel(datasetFacts(c).kind, t)}
                        {when ? ` · ${when}` : ""}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </section>
      {tiles.length ? (
        <section className="rgl-home__featured" aria-labelledby={`${searchId}-featured`}>
          <div className="rgl-home__featuredinner">
            <h2 id={`${searchId}-featured`} className="rgl-home__featuredtitle">
              {picks.length ? t("home.featured") : t("home.inCatalog")}
            </h2>
            <ul className="rgl-home__tiles">
              {tiles.map((c) => (
                <li key={c.id}>
                  <a
                    className="rgl-home__tile"
                    href={safeHref(itemHref?.(c) ?? "#")}
                    onClick={
                      onOpenItem
                        ? (e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                            e.preventDefault();
                            onOpenItem(c);
                          }
                        : undefined
                    }
                  >
                    <CollectionThumbnail className="rgl-home__thumb" collection={c} loading="lazy" />
                    <span className="rgl-home__tiletext">
                      <span className="rgl-home__tiletitle">{c.title}</span>
                      <span className="rgl-home__tilekind">{kindLabel(datasetFacts(c).kind, t)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}

/**
 * A catalog's numbers as tiles: datasets, maps, sources and the latest change, each with an icon, large enough to read
 * across a room. Hidden collections are left out, as everywhere. Not on the Home page itself: for a page of your own,
 * such as a dashboard or a band over a hero picture.
 */
export function HomeStats({ collections }: { collections: PortolanCollection[] }): ReactElement {
  const t = useT();
  const base = catalogStats(collections, t);
  const maps = collections.filter((c) => webMapOf(c)).length;
  const datasets = collections.length - maps;
  const sources = new Set(collections.map((c) => datasetFacts(c).publisher?.name).filter(Boolean)).size;
  const latest = base.find((s) => s.text);
  const tiles = [
    { icon: Database, value: datasets.toLocaleString(t.locale), label: t("home.statDatasets", { n: datasets }) },
    ...(maps ? [{ icon: MapIcon, value: maps.toLocaleString(t.locale), label: t("home.statMaps", { n: maps }) }] : []),
    ...(sources ? [{ icon: Building2, value: sources.toLocaleString(t.locale), label: t("home.statSources", { n: sources }) }] : []),
    ...(latest ? [{ icon: Clock, value: String(latest.value), label: t("hero.latest"), text: true }] : []),
  ];
  return (
    <dl className="rgl-homestats">
      {tiles.map(({ icon: Icon, value, label, text }) => (
        <div key={label} className={text ? "rgl-homestats__tile rgl-homestats__tile--text" : "rgl-homestats__tile"}>
          <dt>
            <span className="rgl-homestats__icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <span className="rgl-homestats__label">{label}</span>
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface HomeFieldsProps {
  /** The home page being edited. */
  value: HomeContent;
  /** Called with the whole home page after each edit. */
  onChange: (value: HomeContent) => void;
  /** Level of the fields' heading. Default 3. */
  headingLevel?: 3 | 4;
}

/**
 * The home page's own design, as form fields: title, tagline, picture, text position, search and featured on or off.
 * FeaturedEditor shows them on the Organization page, so the home page itself stays clean for everyone.
 */
export function HomeFields({ value, onChange, headingLevel = 3 }: HomeFieldsProps): ReactElement {
  const t = useT();
  const { catalog } = usePortolan();
  const imageBad = !!value.image?.trim() && !homeImageOk(value.image.trim());
  const set = (patch: Partial<HomeContent>) => onChange({ ...value, ...patch });
  const H = `h${headingLevel}` as "h3" | "h4";
  return (
    <div className="rgl-homefields">
      <H className="rgl-featurededit__subtitle">{t("portal.home.look")}</H>
      <TextField label={t("portal.site.headline")} value={value.title ?? ""} onChange={(title) => set({ title })} placeholder={catalog?.title} />
      <TextField label={t("portal.site.tagline")} value={value.tagline ?? ""} onChange={(tagline) => set({ tagline })} />
      <TextField
        label={t("portal.site.backgroundPicture")}
        value={value.image ?? ""}
        onChange={(image) => set({ image })}
        inputMode="url"
        placeholder="https://…"
        status={imageBad ? "invalid" : "idle"}
        message={imageBad ? t("portal.home.useAnHttpsAddress") : undefined}
      />
      <SegmentedControl
        label={t("portal.site.textPosition")}
        options={[
          { value: "start", label: t("compare.left") },
          { value: "center", label: t("portal.site.centre") },
        ]}
        value={value.align ?? "start"}
        onChange={(align) => set({ align })}
      />
      <Switch label={t("portal.site.datasetSearch")} checked={value.search !== false} onChange={(search) => set({ search })} />
      <Switch label={t("portal.site.featuredGroups")} checked={value.featured !== false} onChange={(featured) => set({ featured })} />
    </div>
  );
}
