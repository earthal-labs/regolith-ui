import { Map as MapIcon } from "lucide-react";
import { useEffect, useId, useState, type ReactElement } from "react";
import { safeHref } from "../catalog/url";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { datasetFacts, facetOptions, isListed } from "../catalog/discovery";
import { CapIcon } from "../ui/CapIcon";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { catalogStats, HeroBackdrop, HeroSearch, HeroStats, HeroTopics } from "../discovery/HeroParts";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import { TextField } from "../ui/TextField";
import { useOptionalPortal } from "./PortalContext";
import type { FeaturedContent, HomeContent } from "./types";

/** An image the home page may show: https, or a path on this site. Anything else is ignored. */
export function homeImageOk(src: string | undefined): boolean {
  return !!src && (/^https:\/\//i.test(src) || /^\.{0,2}\/(?!\/)/.test(src));
}

/** The home page's content, from the portal's featured record, with defaults from the catalog. */
function useHome(): { featured: FeaturedContent | null; loading: boolean } {
  const portal = useOptionalPortal();
  const [state, setState] = useState<{ featured: FeaturedContent | null; loading: boolean }>({ featured: null, loading: !!portal });
  const adapter = portal?.adapter;
  const version = portal?.version;
  useEffect(() => {
    if (!adapter) return setState({ featured: null, loading: false });
    let live = true;
    adapter
      .getFeatured()
      .then((f) => live && setState({ featured: f, loading: false }))
      .catch(() => live && setState({ featured: null, loading: false }));
    return () => {
      live = false;
    };
  }, [adapter, version]);
  return state;
}

/**
 * The title and tagline an administrator set for the home page (undefined where they kept the catalog's own), so the
 * Datasets hero can say the same thing as Home.
 */
export function useHomeText(defaults?: HomeContent): { title?: string; tagline?: string; loading: boolean } {
  const { featured, loading } = useHome();
  return {
    title: featured?.home?.title || defaults?.title || undefined,
    tagline: featured?.home?.tagline || defaults?.tagline || undefined,
    loading,
  };
}

export interface HomePageProps {
  /** Search from the home page: open the catalog with this query. Leave out to hide the search. */
  onSearch?: (query: string) => void;
  /** The catalog page ("Browse datasets"). */
  datasetsHref?: string;
  /** Open the catalog in the app instead of following the link. */
  onBrowse?: () => void;
  /** The map ("Open the map"). */
  mapHref?: string;
  /** Opens a featured dataset. */
  onOpenItem?: (collection: PortolanCollection) => void;
  /** Link for a featured dataset, for new tabs. */
  itemHref?: (collection: PortolanCollection) => string;
  /** Use these instead of the portal's saved home page (a fixed design, a preview). */
  content?: HomeContent;
  /** What a fresh install says until an administrator designs the page (title, tagline). Default: the catalog's own. */
  defaults?: HomeContent;
  className?: string;
}

/**
 * A one-screen landing page: a big title and tagline over the organization's picture (or the default band), a dataset
 * search, buttons to the catalog and the map, and up to four featured datasets. Administrators design it on the
 * Organization page (FeaturedEditor), so the page itself looks the same for everyone. It fills the space under the site
 * bar and never scrolls: on short screens the featured row goes first.
 */
export function HomePage({ onSearch, datasetsHref, onBrowse, mapHref, onOpenItem, itemHref, content, defaults, className }: HomePageProps): ReactElement {
  const { catalog, getCollection, collections, status } = usePortolan();
  // Until the catalog arrives, quiet bars hold the place of the tags and numbers so the page doesn't jump.
  const pending = status === "loading" && !collections.length;
  const { featured, loading } = useHome();
  const [query, setQuery] = useState("");
  const searchId = useId();
  const home: HomeContent = content ?? featured?.home ?? {};
  const title = home.title || defaults?.title || catalog?.title || "Data catalog";
  const tagline = home.tagline || defaults?.tagline || catalog?.description?.split(/(?<=\.)\s/)[0];
  const image = homeImageOk(home.image) ? home.image : undefined;
  const showSearch = home.search !== false && !!onSearch;
  const picks = home.featured === false ? [] : (featured?.items ?? []).map((id) => getCollection(id)).filter((c): c is PortolanCollection => !!c);
  // Nothing picked: show the newest few, so a fresh catalog's home page isn't bare.
  const tiles = (picks.length ? picks : home.featured === false ? [] : collections.slice(0, 4)).slice(0, 4);
  const listed = collections.filter(isListed);
  const topics = showSearch ? facetOptions(listed, "keyword").slice(0, 5) : [];

  return (
    <div
      className={["rgl-home", image ? "rgl-home--image" : "", home.align === "center" ? "rgl-home--center" : "", className].filter(Boolean).join(" ")}
      aria-busy={loading || undefined}
    >
      <section className="rgl-hero rgl-home__hero" aria-labelledby={`${searchId}-title`}>
        {image ? <img className="rgl-home__image" src={image} alt="" /> : <HeroBackdrop />}
        <div className="rgl-home__inner">
          <h1 id={`${searchId}-title`} className="rgl-hero__title">
            {title}
          </h1>
          {tagline ? <p className="rgl-hero__text">{tagline}</p> : null}
          {showSearch ? <HeroSearch value={query} onChange={setQuery} onSubmit={(q) => onSearch!(q)} /> : null}
          {topics.length ? (
            <HeroTopics topics={topics.map((t) => t.value)} onTopic={(t) => onSearch!(t)} />
          ) : showSearch && pending ? (
            <span className="rgl-hero__topics rgl-hero__pending rgl-hero__pending--topics" aria-hidden="true" />
          ) : null}
          <div className="rgl-home__buttons">
            {datasetsHref !== undefined || onBrowse ? (
              <a
                className="rgl-button rgl-button--primary"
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
                <span className="rgl-trim">Browse datasets</span>
              </a>
            ) : null}
            {mapHref !== undefined ? (
              <a className="rgl-button rgl-home__secondary" href={safeHref(mapHref)}>
                <CapIcon>
                  <MapIcon size={16} aria-hidden="true" />
                </CapIcon>
                <span className="rgl-trim">Open the map</span>
              </a>
            ) : null}
          </div>
          {listed.length ? (
            <HeroStats stats={catalogStats(listed)} />
          ) : pending ? (
            <span className="rgl-hero__stats rgl-hero__pending rgl-hero__pending--stats" aria-hidden="true" />
          ) : null}
        </div>
      </section>
      {tiles.length ? (
        <section className="rgl-home__featured" aria-labelledby={`${searchId}-featured`}>
          <div className="rgl-home__featuredinner">
            <h2 id={`${searchId}-featured`} className="rgl-home__featuredtitle">
              {picks.length ? "Featured" : "In the catalog"}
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
                      <span className="rgl-home__tilekind">{datasetFacts(c).kind}</span>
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

export interface HomeFieldsProps {
  value: HomeContent;
  onChange: (value: HomeContent) => void;
  /** Level of the fields' heading. Default 3. */
  headingLevel?: 3 | 4;
}

/**
 * The home page's own design, as form fields: title, tagline, picture, text position, search and featured on or off.
 * FeaturedEditor shows them on the Organization page, so the home page itself stays clean for everyone.
 */
export function HomeFields({ value, onChange, headingLevel = 3 }: HomeFieldsProps): ReactElement {
  const { catalog } = usePortolan();
  const imageBad = !!value.image?.trim() && !homeImageOk(value.image.trim());
  const set = (patch: Partial<HomeContent>) => onChange({ ...value, ...patch });
  const H = `h${headingLevel}` as "h3" | "h4";
  return (
    <div className="rgl-homefields">
      <H className="rgl-featurededit__subtitle">Look</H>
      <TextField
        label="Title"
        value={value.title ?? ""}
        onChange={(title) => set({ title })}
        placeholder={catalog?.title}
        hint="Leave empty to use the catalog's title."
      />
      <TextField label="Tagline" value={value.tagline ?? ""} onChange={(tagline) => set({ tagline })} hint="One or two sentences." />
      <TextField
        label="Background picture"
        value={value.image ?? ""}
        onChange={(image) => set({ image })}
        inputMode="url"
        placeholder="https://…"
        hint="An https address, or a path on this site. Leave empty for the default band."
        status={imageBad ? "invalid" : "idle"}
        message={imageBad ? "Use an https:// address or a path such as /images/home.jpg." : undefined}
      />
      <SegmentedControl
        label="Text position"
        options={[
          { value: "start", label: "Left" },
          { value: "center", label: "Centre" },
        ]}
        value={value.align ?? "start"}
        onChange={(align) => set({ align })}
      />
      <Switch label="Show the dataset search" checked={value.search !== false} onChange={(search) => set({ search })} />
      <Switch label="Show featured datasets" checked={value.featured !== false} onChange={(featured) => set({ featured })} />
    </div>
  );
}
