import { Map as MapIcon, Search } from "lucide-react";
import { useEffect, useId, useState, type ReactElement } from "react";
import { safeHref } from "../catalog/url";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { datasetFacts, facetOptions, freshnessLabel, isListed } from "../catalog/discovery";
import { webMapOf } from "../catalog/webmap";
import { CapIcon } from "../ui/CapIcon";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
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
  className?: string;
}

/**
 * A one-screen landing page: a big title and tagline over the organization's picture (or the default band), a dataset
 * search, buttons to the catalog and the map, and up to four featured datasets. Administrators design it on the
 * Organization page (FeaturedEditor), so the page itself looks the same for everyone. It fills the space under the site
 * bar and never scrolls: on short screens the featured row goes first.
 */
export function HomePage({ onSearch, datasetsHref, onBrowse, mapHref, onOpenItem, itemHref, content, className }: HomePageProps): ReactElement {
  const { catalog, getCollection, collections, status } = usePortolan();
  // Until the catalog arrives, quiet bars hold the place of the tags and numbers so the page doesn't jump.
  const pending = status === "loading" && !collections.length;
  const { featured, loading } = useHome();
  const [query, setQuery] = useState("");
  const searchId = useId();
  const home: HomeContent = content ?? featured?.home ?? {};
  const title = home.title || catalog?.title || "Data catalog";
  const tagline = home.tagline ?? catalog?.description?.split(/(?<=\.)\s/)[0];
  const image = homeImageOk(home.image) ? home.image : undefined;
  const showSearch = home.search !== false && !!onSearch;
  const picks = home.featured === false ? [] : (featured?.items ?? []).map((id) => getCollection(id)).filter((c): c is PortolanCollection => !!c);
  // Nothing picked: show the newest few, so a fresh catalog's home page isn't bare.
  const tiles = (picks.length ? picks : home.featured === false ? [] : collections.slice(0, 4)).slice(0, 4);
  const listed = collections.filter(isListed);
  const maps = listed.filter((c) => webMapOf(c)).length;
  const datasets = listed.length - maps;
  // The newest change anywhere in the catalog, as the cards say it ("Updated yesterday").
  const newest = listed
    .map((c) => datasetFacts(c))
    .filter((f) => f.updated || f.created)
    .sort((a, b) => Date.parse(b.updated ?? b.created!) - Date.parse(a.updated ?? a.created!))[0];
  const fresh = newest ? freshnessLabel({ updated: newest.updated ?? newest.created }) : undefined;
  const topics = showSearch ? facetOptions(listed, "keyword").slice(0, 5) : [];

  return (
    <div
      className={["rgl-home", image ? "rgl-home--image" : "", home.align === "center" ? "rgl-home--center" : "", className].filter(Boolean).join(" ")}
      aria-busy={loading || undefined}
    >
      <section className="rgl-home__hero" aria-labelledby={`${searchId}-title`}>
        {image ? <img className="rgl-home__image" src={image} alt="" /> : <HomeContours />}
        {!image && home.align !== "center" && tiles.length >= 2 ? (
          // Wide screens: a few of the featured datasets fanned out beside the title, as a preview of what's inside.
          <div className="rgl-home__collage" aria-hidden="true">
            {tiles.slice(0, 3).map((c) => (
              <figure key={c.id} className="rgl-home__card">
                <CollectionThumbnail className="rgl-home__cardimg" collection={c} loading="lazy" />
                <figcaption className="rgl-home__cardcap">{c.title}</figcaption>
              </figure>
            ))}
          </div>
        ) : null}
        <div className="rgl-home__inner">
          <h1 id={`${searchId}-title`} className="rgl-home__title">
            {title}
          </h1>
          {tagline ? <p className="rgl-home__tagline">{tagline}</p> : null}
          {showSearch ? (
            <form
              className="rgl-hero__search"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                onSearch!(query.trim());
              }}
            >
              <label htmlFor={searchId} className="rgl-visually-hidden">
                Search datasets
              </label>
              <Search size={20} aria-hidden="true" className="rgl-hero__searchicon" />
              <input id={searchId} type="search" value={query} placeholder="Search datasets, places, variables" onChange={(e) => setQuery(e.target.value)} />
            </form>
          ) : null}
          {topics.length ? (
            <ul className="rgl-home__topics" aria-label="Popular tags">
              {topics.map((t) => (
                <li key={t.value}>
                  <button type="button" className="rgl-home__topic" onClick={() => onSearch!(t.value)}>
                    <span className="rgl-trim">{t.value}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : showSearch && pending ? (
            <span className="rgl-home__pending rgl-home__pending--topics" aria-hidden="true" />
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
            <dl className="rgl-home__stats">
              <div>
                <dt>{datasets === 1 ? "dataset" : "datasets"}</dt>
                <dd>{datasets}</dd>
              </div>
              {maps ? (
                <div>
                  <dt>{maps === 1 ? "map" : "maps"}</dt>
                  <dd>{maps}</dd>
                </div>
              ) : null}
              {fresh ? (
                <div className="rgl-home__fresh">
                  <dt>Latest change</dt>
                  <dd>{fresh.replace(/^Updated /, "")}</dd>
                </div>
              ) : null}
            </dl>
          ) : pending ? (
            <span className="rgl-home__pending rgl-home__pending--stats" aria-hidden="true" />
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

/**
 * The default band's decoration: slow-drifting contour lines, like a topographic map, drawn once as SVG. Hidden from
 * assistive technology, still with reduced motion, and dropped in forced-colours mode.
 */
function HomeContours(): ReactElement {
  const rings = (cx: number, cy: number, n: number, r0: number, step: number, wobble: number, phase: number) =>
    Array.from({ length: n }, (_, i) => {
      const r = r0 + i * step;
      const pts = Array.from({ length: 48 }, (_, k) => {
        const a = (k / 48) * Math.PI * 2;
        const w = 1 + wobble * Math.sin(a * 3 + phase + i * 0.35) + wobble * 0.6 * Math.cos(a * 5 - phase + i * 0.2);
        return `${(cx + Math.cos(a) * r * w * 1.35).toFixed(1)},${(cy + Math.sin(a) * r * w).toFixed(1)}`;
      });
      return `M${pts.join("L")}Z`;
    });
  const paths = [...rings(1180, 640, 14, 30, 34, 0.09, 0.4), ...rings(220, 120, 9, 24, 30, 0.12, 1.9)];
  return (
    <svg className="rgl-home__contours" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
