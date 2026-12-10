import { Map as MapIcon, Pencil, Search } from "lucide-react";
import { useEffect, useId, useState, type ReactElement } from "react";
import { safeHref } from "../catalog/url";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { datasetFacts } from "../catalog/discovery";
import { Notice } from "../layout/feedback";
import { CapIcon } from "../ui/CapIcon";
import { CollectionThumbnail } from "../ui/CollectionThumbnail";
import { Dialog } from "../ui/Dialog";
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
function useHome(): { featured: FeaturedContent | null; reload: () => void; loading: boolean } {
  const portal = useOptionalPortal();
  const [state, setState] = useState<{ featured: FeaturedContent | null; loading: boolean }>({ featured: null, loading: !!portal });
  const [tick, setTick] = useState(0);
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
  }, [adapter, version, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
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
 * search, buttons to the catalog and the map, and up to four featured datasets. An administrator ("portal:configure")
 * gets "Edit home page", which saves to the portal's featured record; everyone else sees the result. It fills the space
 * under the site bar and never scrolls: on short screens the featured row goes first.
 */
export function HomePage({ onSearch, datasetsHref, onBrowse, mapHref, onOpenItem, itemHref, content, className }: HomePageProps): ReactElement {
  const { catalog, getCollection, collections } = usePortolan();
  const portal = useOptionalPortal();
  const { featured, reload, loading } = useHome();
  const [editing, setEditing] = useState(false);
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
  const canEdit = !content && !!portal?.can("portal:configure");

  return (
    <div
      className={["rgl-home", image ? "rgl-home--image" : "", home.align === "center" ? "rgl-home--center" : "", className].filter(Boolean).join(" ")}
      aria-busy={loading || undefined}
    >
      <section className="rgl-home__hero" aria-labelledby={`${searchId}-title`}>
        {image ? <img className="rgl-home__image" src={image} alt="" /> : null}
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
        </div>
        {canEdit ? (
          <button type="button" className="rgl-button rgl-home__edit" onClick={() => setEditing(true)}>
            <CapIcon>
              <Pencil size={16} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">Edit home page</span>
          </button>
        ) : null}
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
      {canEdit ? <HomeEditor open={editing} onClose={() => setEditing(false)} onSaved={reload} current={featured?.home ?? {}} /> : null}
    </div>
  );
}

export interface HomeEditorProps {
  open: boolean;
  onClose: () => void;
  /** Called after a save. */
  onSaved?: () => void;
  /** What is saved now. */
  current: HomeContent;
}

/** The home page's settings in a dialog: title, tagline, picture, text position, search and featured on or off. */
export function HomeEditor({ open, onClose, onSaved, current }: HomeEditorProps): ReactElement | null {
  const portal = useOptionalPortal();
  const { catalog } = usePortolan();
  const [draft, setDraft] = useState<HomeContent>(current);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setDraft(current);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when the dialog opens
  }, [open]);
  if (!portal) return null;
  const imageBad = !!draft.image?.trim() && !homeImageOk(draft.image.trim());
  const set = (patch: Partial<HomeContent>) => setDraft((d) => ({ ...d, ...patch }));
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const now = await portal.adapter.getFeatured();
      await portal.adapter.setFeatured({ ...now, home: { ...draft, image: draft.image?.trim() || undefined } });
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      heading="Edit home page"
      footer={
        <>
          <button type="button" className="rgl-button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="rgl-button rgl-button--primary" disabled={saving || imageBad} onClick={() => void save()}>
            {saving ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="rgl-stack">
        {error ? <Notice kind="error">{error}</Notice> : null}
        <TextField
          label="Title"
          value={draft.title ?? ""}
          onChange={(title) => set({ title })}
          placeholder={catalog?.title}
          hint="Leave empty to use the catalog's title."
        />
        <TextField label="Tagline" value={draft.tagline ?? ""} onChange={(tagline) => set({ tagline })} hint="One or two sentences." />
        <TextField
          label="Background picture"
          value={draft.image ?? ""}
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
          value={draft.align ?? "start"}
          onChange={(align) => set({ align })}
        />
        <Switch label="Show the dataset search" checked={draft.search !== false} onChange={(search) => set({ search })} />
        <Switch label="Show featured datasets" checked={draft.featured !== false} onChange={(featured) => set({ featured })} />
        <p className="rgl-muted">Choose which datasets are featured on the Organization page.</p>
      </div>
    </Dialog>
  );
}
