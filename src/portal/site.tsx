import { Check, Eye, ImageUp, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { ActionButton } from "../ui/ActionButton";
import { Skeleton } from "../ui/Skeleton";
import { InputMessage, TextField } from "../ui/TextField";
import { previewSiteBrand } from "./brand";
import { BRAND_DATA_URL_MAX, brandColorOk, brandImageOk, contrastRatio, readableAccent, siteBrandFields } from "./brandCore";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { FeaturedContent as Featured, HomeContent, SiteBrand } from "./types";
import { CapIcon } from "../ui/CapIcon";
import { Dialog } from "../ui/Dialog";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import { FeaturedPicks } from "./featured";
import { homeImageOk } from "./home";
import { HomePreview } from "./homePreview";

/** Accent colours to start from, each readable on white. The first is the library's own. */
export const BRAND_SWATCHES: { value: string; label: string }[] = [
  { value: "#1d5fb8", label: "Blue" },
  { value: "#0f6f74", label: "Teal" },
  { value: "#2c6e3f", label: "Green" },
  { value: "#5b3fb3", label: "Violet" },
  { value: "#a8325e", label: "Rose" },
  { value: "#b3401b", label: "Rust" },
  { value: "#3b4a5c", label: "Slate" },
];
const DEFAULT_ACCENT = BRAND_SWATCHES[0]!.value;

export interface BrandImageFieldProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  /** How the picture is previewed: a wide logo or a square tab icon. */
  shape?: "logo" | "icon";
}

/** A picture as an address, or a small file read in as a data: image (kept with the site's settings). */
export function BrandImageField({ label, hint, value, onChange, shape = "logo" }: BrandImageFieldProps): ReactElement {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const id = useId();
  const inline = value.startsWith("data:");
  const bad = !!value.trim() && !brandImageOk(value.trim());
  const pick = (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type)) return setFileError("Use a PNG, JPEG, GIF, WebP or SVG file.");
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result ?? "");
      if (url.length > BRAND_DATA_URL_MAX) setFileError("That file is too big to keep here (about 30 KB at most). Put it on the web and paste its address.");
      else onChange(url);
    };
    reader.onerror = () => setFileError("That file couldn't be read.");
    reader.readAsDataURL(file);
  };
  return (
    <div className="rgl-brandimage">
      <div className="rgl-brandimage__field">
        {inline ? (
          <div className="rgl-brandimage__inline">
            <span className="rgl-textfield__label" id={`${id}-label`}>
              {label}
            </span>
            {hint ? <span className="rgl-textfield__hint">{hint}</span> : null}
            <p className="rgl-brandimage__file">
              <span className="rgl-trim">Uploaded file</span>
            </p>
          </div>
        ) : (
          <TextField
            label={label}
            hint={hint}
            value={value}
            onChange={onChange}
            inputMode="url"
            placeholder="https://…"
            status={bad ? "invalid" : "idle"}
            message={bad ? "Use an https:// address or a path such as /images/logo.svg." : undefined}
          />
        )}
      </div>
      <div className="rgl-brandimage__actions">
        <span className={`rgl-brandimage__preview rgl-brandimage__preview--${shape}`} aria-hidden="true">
          {brandImageOk(value.trim()) ? <img src={value.trim()} alt="" /> : null}
        </span>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
          className="rgl-visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" className="rgl-button" onClick={() => fileRef.current?.click()} aria-label={`Upload a file for ${label.toLowerCase()}`}>
          <ImageUp size={16} aria-hidden="true" />
          <span className="rgl-trim">Upload</span>
        </button>
        {value ? (
          <button type="button" className="rgl-button rgl-button--quiet" onClick={() => onChange("")} aria-label={`Remove ${label.toLowerCase()}`}>
            <X size={16} aria-hidden="true" />
            <span className="rgl-trim">Remove</span>
          </button>
        ) : null}
      </div>
      {fileError ? <InputMessage status="invalid">{fileError}</InputMessage> : null}
    </div>
  );
}

export interface AccentPickerProps {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Also a hex text field (default). The colour well beside the swatches takes any colour either way. */
  hex?: boolean;
  /** The line under the label. Default: where the colour is used. Pass null for none. */
  hint?: string | null;
}

/** The accent colour: a row of ready-made swatches, or any colour. Shows when a colour is darkened to stay readable. */
export function AccentPicker({
  value,
  onChange,
  hex: hexField = true,
  hint = "Buttons, links, selected items and the Home band.",
}: AccentPickerProps): ReactElement {
  const id = useId();
  const current = brandColorOk(value) ? value!.toLowerCase() : DEFAULT_ACCENT;
  const [hex, setHex] = useState(current);
  useEffect(() => setHex(current), [current]);
  const shown = readableAccent(current);
  const custom = !BRAND_SWATCHES.some((s) => s.value === current);
  return (
    <fieldset className="rgl-accent">
      <legend className="rgl-textfield__label">Accent colour</legend>
      {hint ? <span className="rgl-textfield__hint">{hint}</span> : null}
      <div className="rgl-accent__swatches">
        {BRAND_SWATCHES.map((s) => {
          const on = s.value === current;
          return (
            <label key={s.value} className="rgl-accent__swatch" style={{ background: s.value }} title={s.label}>
              <input
                type="radio"
                name={`${id}-swatch`}
                className="rgl-visually-hidden"
                checked={on}
                onChange={() => onChange(s.value === DEFAULT_ACCENT ? undefined : s.value)}
                aria-label={s.label}
              />
              {on ? <Check size={16} aria-hidden="true" /> : null}
            </label>
          );
        })}
        <label className={["rgl-accent__custom", custom ? "rgl-accent__custom--on" : ""].filter(Boolean).join(" ")} title="Any colour">
          <input type="color" value={current} onChange={(e) => onChange(e.target.value.toLowerCase())} aria-label="Any colour" />
        </label>
      </div>
      {hexField ? (
        <div className="rgl-accent__hex">
          <TextField
            label="Hex"
            id={`${id}-hex`}
            value={hex}
            onChange={(v) => {
              setHex(v);
              const t = v.trim().toLowerCase();
              const full = /^#?[0-9a-f]{6}$/.test(t) ? (t.startsWith("#") ? t : `#${t}`) : null;
              if (full) onChange(full === DEFAULT_ACCENT ? undefined : full);
            }}
            status={/^#?[0-9a-f]{6}$/i.test(hex.trim()) ? "idle" : "invalid"}
            message={/^#?[0-9a-f]{6}$/i.test(hex.trim()) ? undefined : "Six hex digits, such as #1d5fb8."}
          />
        </div>
      ) : null}
      {shown !== current ? (
        <InputMessage status="warning">
          Shown as {shown}, a little darker, so white text on it and links in it stay readable ({contrastRatio(shown, "#ffffff").toFixed(1)}:1).
        </InputMessage>
      ) : null}
    </fieldset>
  );
}

/** A small, non-interactive picture of the site bar, a button and a link in the draft brand. */
function BrandPreview({ brand, fallbackName }: { brand: SiteBrand; fallbackName: string }) {
  const accent = readableAccent(brandColorOk(brand.accent) ? brand.accent! : DEFAULT_ACCENT);
  const logo = brand.logo?.trim();
  const icon = brand.favicon?.trim();
  return (
    <figure className="rgl-brandpreview" aria-label="Preview">
      <div className="rgl-brandpreview__tab" aria-hidden="true">
        <span className="rgl-brandpreview__favicon">{icon && brandImageOk(icon) ? <img src={icon} alt="" /> : null}</span>
        <span className="rgl-trim">{brand.name?.trim() || fallbackName}</span>
      </div>
      <div className="rgl-brandpreview__bar" aria-hidden="true">
        {logo && brandImageOk(logo) ? <img className="rgl-brandpreview__logo" src={logo} alt="" /> : null}
        <span className="rgl-brandpreview__name rgl-trim">{brand.name?.trim() || fallbackName}</span>
        <span className="rgl-brandpreview__tabitem" style={{ background: `color-mix(in srgb, ${accent} 10%, white)` }}>
          Datasets
        </span>
      </div>
      <div className="rgl-brandpreview__body" aria-hidden="true">
        <span className="rgl-brandpreview__button" style={{ background: accent }}>
          Browse datasets
        </span>
        <span className="rgl-brandpreview__link" style={{ color: accent }}>
          A link
        </span>
      </div>
      <figcaption className="rgl-muted">This page shows your changes as you make them. Everyone else sees them once you save.</figcaption>
    </figure>
  );
}

export interface SiteEditorProps {
  headingLevel?: 2 | 3;
  className?: string;
}

/**
 * Organization > Site (needs "portal:configure"): the site's name in the bar and the browser tab, its logo, the tab's
 * icon and the accent colour. The page itself previews the draft while it is open; saving makes it everyone's.
 */
export function SiteEditor({ headingLevel = 2, className }: SiteEditorProps): ReactElement | null {
  const { adapter, can, changed } = usePortal();
  const { catalog } = usePortolan();
  const featured = usePortalQuery((a) => a.getFeatured(), []);
  const [draft, setDraft] = useState<SiteBrand>({});
  const [error, setError] = useState<string | null>(null);
  const saved = featured.data?.site ?? {};
  useEffect(() => {
    if (featured.data) setDraft(featured.data.site ?? {});
  }, [featured.data]);
  const clean = siteBrandFields(draft);
  const dirty = !!featured.data && JSON.stringify(clean) !== JSON.stringify(siteBrandFields(saved));
  // The live page shows the draft while there is one; leaving the page drops it.
  useEffect(() => {
    previewSiteBrand(dirty ? clean : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clean is derived from draft
  }, [dirty, JSON.stringify(clean)]);
  useEffect(() => () => previewSiteBrand(null), []);

  if (!can("portal:configure")) return null;
  if (featured.loading && !featured.data) return <Skeleton lines={4} />;
  const H = `h${headingLevel}` as "h2" | "h3";
  const set = (patch: Partial<SiteBrand>) => setDraft((d) => ({ ...d, ...patch }));
  const invalid = [draft.logo, draft.favicon].some((v) => !!v?.trim() && !brandImageOk(v.trim()));
  const fallbackName = catalog?.title ?? "Catalog";

  return (
    <section className={["rgl-featurededit rgl-siteedit", className].filter(Boolean).join(" ")} aria-labelledby="rgl-site-edit">
      <H id="rgl-site-edit" className="rgl-featurededit__title">
        Site
      </H>
      <p className="rgl-muted">How the site presents itself on every page: its name, logo, tab icon and colour.</p>
      <div className="rgl-siteedit__cols">
        <div className="rgl-homefields">
          <TextField
            label="Site name"
            value={draft.name ?? ""}
            onChange={(name) => set({ name })}
            placeholder={fallbackName}
            hint="In the bar at the top of every page and in the browser tab."
          />
          <BrandImageField
            label="Logo"
            hint="Before the name in the bar. A wide or square picture; SVG or PNG works best."
            value={draft.logo ?? ""}
            onChange={(logo) => set({ logo })}
          />
          <BrandImageField
            label="Tab icon"
            hint="The small picture in the browser tab. Square, at least 32 by 32 pixels."
            value={draft.favicon ?? ""}
            onChange={(favicon) => set({ favicon })}
            shape="icon"
          />
          <AccentPicker value={draft.accent} onChange={(accent) => set({ accent })} />
        </div>
        <BrandPreview brand={draft} fallbackName={fallbackName} />
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <div className="rgl-featurededit__actions">
        <button type="button" className="rgl-button" disabled={!dirty} onClick={() => setDraft(saved)}>
          <span className="rgl-trim">Undo changes</span>
        </button>
        <ActionButton
          kind="primary"
          disabled={!dirty || invalid}
          busyLabel="Saving"
          onClick={async () => {
            setError(null);
            try {
              const current = await adapter.getFeatured();
              await adapter.setFeatured({ ...current, site: clean });
              previewSiteBrand(null);
              changed();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            }
          }}
        >
          Save site
        </ActionButton>
      </div>
    </section>
  );
}

export interface SiteSettingsProps {
  /** What Home says until an administrator writes their own, for the placeholders and the preview. */
  homeDefaults?: HomeContent;
  /** Level of the section headings (Brand, Home page, Featured). Default 2. */
  headingLevel?: 2 | 3;
  className?: string;
}

/**
 * Organization > Site in one short form (needs "portal:configure"): the brand (name, logo, tab icon, colour), the Home
 * page's words and switches, and what is featured. One skeleton while it loads, one Save for all of it. The page
 * previews the brand as you change it; Preview Home shows the Home page as a laptop would.
 */
export function SiteSettings({ homeDefaults, headingLevel = 2, className }: SiteSettingsProps): ReactElement | null {
  const { adapter, can, changed } = usePortal();
  const { catalog } = usePortolan();
  const featured = usePortalQuery((a) => a.getFeatured(), []);
  const [draft, setDraft] = useState<Featured>({ items: [], groups: [] });
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  useEffect(() => {
    if (featured.data) setDraft(featured.data);
  }, [featured.data]);
  const site = draft.site ?? {};
  const home = draft.home ?? {};
  const clean = siteBrandFields(site);
  const savedSite = siteBrandFields(featured.data?.site ?? {});
  const brandDirty = !!featured.data && JSON.stringify(clean) !== JSON.stringify(savedSite);
  const dirty = !!featured.data && JSON.stringify({ ...draft, site: clean }) !== JSON.stringify({ ...featured.data, site: savedSite });
  useEffect(() => {
    previewSiteBrand(brandDirty ? clean : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clean is derived from draft
  }, [brandDirty, JSON.stringify(clean)]);
  useEffect(() => () => previewSiteBrand(null), []);

  if (!can("portal:configure")) return null;
  const H = `h${headingLevel}` as "h2" | "h3";
  const cls = ["rgl-sitesettings", className].filter(Boolean).join(" ");
  if (featured.loading && !featured.data)
    return (
      <div className={cls} aria-busy="true">
        <Skeleton shape="rect" height="22rem" />
      </div>
    );
  const setSite = (patch: Partial<SiteBrand>) => setDraft((d) => ({ ...d, site: { ...d.site, ...patch } }));
  const setHome = (patch: Partial<HomeContent>) => setDraft((d) => ({ ...d, home: { ...d.home, ...patch } }));
  const imageBad = !!home.image?.trim() && !homeImageOk(home.image.trim());
  const invalid = imageBad || [site.logo, site.favicon].some((v) => !!v?.trim() && !brandImageOk(v.trim()));
  const fallbackName = catalog?.title ?? "Catalog";

  return (
    <div className={cls}>
      <section className="rgl-sitesettings__section" aria-labelledby="rgl-site-brand">
        <H id="rgl-site-brand" className="rgl-sitesettings__title">
          Brand
        </H>
        <div className="rgl-sitesettings__grid">
          <TextField label="Site name" value={site.name ?? ""} onChange={(name) => setSite({ name })} placeholder={fallbackName} />
          <AccentPicker value={site.accent} onChange={(accent) => setSite({ accent })} hex={false} hint={null} />
          <BrandImageField label="Logo" value={site.logo ?? ""} onChange={(logo) => setSite({ logo })} />
          <BrandImageField label="Tab icon" value={site.favicon ?? ""} onChange={(favicon) => setSite({ favicon })} shape="icon" />
        </div>
      </section>

      <section className="rgl-sitesettings__section" aria-labelledby="rgl-site-home">
        <div className="rgl-sitesettings__head">
          <H id="rgl-site-home" className="rgl-sitesettings__title">
            Home page
          </H>
          <button type="button" className="rgl-button rgl-button--quiet" onClick={() => setPreviewing(true)}>
            <CapIcon>
              <Eye size={16} aria-hidden="true" />
            </CapIcon>
            <span className="rgl-trim">Preview</span>
          </button>
        </div>
        <div className="rgl-sitesettings__grid">
          <TextField label="Headline" value={home.title ?? ""} onChange={(title) => setHome({ title })} placeholder={homeDefaults?.title ?? fallbackName} />
          <TextField label="Tagline" value={home.tagline ?? ""} onChange={(tagline) => setHome({ tagline })} placeholder={homeDefaults?.tagline} />
          <TextField
            label="Background picture"
            value={home.image ?? ""}
            onChange={(image) => setHome({ image })}
            inputMode="url"
            placeholder="https://… (empty for the default band)"
            status={imageBad ? "invalid" : "idle"}
            message={imageBad ? "Use an https:// address or a path such as /images/home.jpg." : undefined}
          />
          <SegmentedControl
            label="Text position"
            options={[
              { value: "start", label: "Left" },
              { value: "center", label: "Centre" },
            ]}
            value={home.align ?? "start"}
            onChange={(align) => setHome({ align })}
          />
        </div>
        <div className="rgl-sitesettings__switches">
          <Switch label="Dataset search" checked={home.search !== false} onChange={(search) => setHome({ search })} />
          <Switch label="Featured datasets" checked={home.featured !== false} onChange={(featuredOn) => setHome({ featured: featuredOn })} />
        </div>
      </section>

      <section className="rgl-sitesettings__section" aria-labelledby="rgl-site-featured">
        <H id="rgl-site-featured" className="rgl-sitesettings__title">
          Featured
        </H>
        <p className="rgl-sitesettings__lead">On Home and at the top of Datasets, in this order. Only what everyone can see.</p>
        <FeaturedPicks value={draft} onChange={setDraft} headingLevel={Math.min(headingLevel + 1, 4) as 3 | 4} />
      </section>

      {error ? <Notice kind="error">{error}</Notice> : null}
      {/* One Save for the whole page, kept in view at the bottom of the window while there is something to save. */}
      <div className={`rgl-sitesettings__bar${dirty ? " rgl-sitesettings__bar--dirty" : ""}`}>
        <span className="rgl-sitesettings__status rgl-muted" role="status">
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        <button type="button" className="rgl-button" disabled={!dirty} onClick={() => featured.data && setDraft(featured.data)}>
          <span className="rgl-trim">Undo</span>
        </button>
        <ActionButton
          kind="primary"
          disabled={!dirty || invalid}
          busyLabel="Saving"
          onClick={async () => {
            setError(null);
            try {
              await adapter.setFeatured({ ...draft, site: clean });
              previewSiteBrand(null);
              changed();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
              throw e;
            }
          }}
        >
          Save
        </ActionButton>
      </div>
      {previewing ? (
        <Dialog open onClose={() => setPreviewing(false)} heading="Home page preview" size="lg" className="rgl-sitesettings__preview">
          <HomePreview home={home} defaults={homeDefaults} />
        </Dialog>
      ) : null}
    </div>
  );
}
