import { FilePicker } from "../ui/FileDrop";
import { Select } from "../ui/Select";
import { SwatchPicker } from "../ui/SwatchPicker";
import { Eye, ImageUp, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { Skeleton } from "../ui/Skeleton";
import { InputMessage, TextField } from "../ui/TextField";
import { previewSiteBrand } from "./brand";
import { BRAND_DATA_URL_MAX, brandColorOk, brandImageOk, contrastRatio, readableAccent, siteBrandFields } from "./brandCore";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { FeaturedContent as Featured, FooterLink, HomeContent, MapDefaults, OrganizationProfile, SiteBrand } from "./types";
import { DEFAULT_BASEMAPS, type BasemapOption } from "../tools/BasemapGallery";
import { Dialog } from "../ui/Dialog";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";
import { FeaturedPicks } from "./featured";
import { FormActions } from "../ui/FormActions";
import { FormSections, type FormSection } from "../ui/FormSections";
import { homeImageOk } from "./home";
import { HomePreview } from "./homePreview";
import { isWebMap } from "../catalog/webmap";
import { BannerFields, bannerDraft, bannerProblems, bannerSummary, bannerToSave } from "./bannerEditor";
import { Button, IconButton } from "../ui/Button";
import { languageName, menuLanguages } from "../templates/LanguageMenu";
import { INTERFACE_LANGUAGES } from "../i18n/I18n";
import { CheckboxGroup } from "../ui/Choice";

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
  /** Visible label. */
  label: string;
  /** Help text under the label, such as the size that works best. */
  hint?: string;
  /** The image as a URL or data URL, or "" for none. */
  value: string;
  /** Called with the new image, or "" when it is removed. */
  onChange: (value: string) => void;
  /** How the picture is previewed: a wide logo or a square tab icon. */
  shape?: "logo" | "icon";
}

/** A picture as an address, or a small file read in as a data: image (kept with the site's settings). */
export function BrandImageField({ label, hint, value, onChange, shape = "logo" }: BrandImageFieldProps): ReactElement {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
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
  const pictureOk = brandImageOk(value.trim());
  // The thumbnail, Upload and Remove sit inside the address box, so they always line up with it.
  const tools = (
    <span className="rgl-brandimage__tools">
      {pictureOk ? (
        <span className={`rgl-brandimage__preview rgl-brandimage__preview--${shape}`} aria-hidden="true">
          <img src={value.trim()} alt="" />
        </span>
      ) : null}
      <IconButton
        label={`Upload a file for ${label.toLowerCase()}`}
        icon={<ImageUp size={16} aria-hidden="true" />}
        onClick={() => fileRef.current?.click()}
        title="Upload"
      />
      {value ? (
        <IconButton label={`Remove ${label.toLowerCase()}`} icon={<X size={16} aria-hidden="true" />} onClick={() => onChange("")} title="Remove" />
      ) : null}
    </span>
  );
  return (
    <div className="rgl-brandimage">
      <TextField
        label={label}
        hint={hint}
        value={inline ? "Uploaded file" : value}
        readOnly={inline}
        onChange={onChange}
        inputMode="url"
        placeholder="https://…"
        status={!inline && bad ? "invalid" : "idle"}
        message={!inline && bad ? "Use an https:// address or a path such as /images/logo.svg." : undefined}
        suffix={tools}
      />
      <FilePicker ref={fileRef} accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" onFiles={(files) => pick(files?.[0])} />
      {fileError ? <InputMessage status="invalid">{fileError}</InputMessage> : null}
    </div>
  );
}

export interface AccentPickerProps {
  /** The accent colour as `#rrggbb`, or undefined for the default. */
  value: string | undefined;
  /** Called with the new colour, or undefined to go back to the default. */
  onChange: (value: string | undefined) => void;
  /** Also a hex text field (default). The colour well beside the swatches takes any colour either way. */
  hex?: boolean;
  /** The line under the label. Default: where the colour is used. Pass null for none. */
  hint?: string | null;
}

/** The accent colour: a row of ready-made swatches, or any colour. Shows when a colour is darkened to stay readable. */
export function AccentPicker({ value, onChange, hex: hexField = true, hint = null }: AccentPickerProps): ReactElement {
  const id = useId();
  const current = brandColorOk(value) ? value!.toLowerCase() : DEFAULT_ACCENT;
  const [hex, setHex] = useState(current);
  useEffect(() => setHex(current), [current]);
  const shown = readableAccent(current);
  return (
    <SwatchPicker
      className="rgl-accent"
      shape="circle"
      label="Accent colour"
      hint={hint}
      value={current}
      onChange={(v) => onChange(v === DEFAULT_ACCENT ? undefined : v)}
      options={BRAND_SWATCHES.map((sw) => ({ value: sw.value, label: sw.label, swatch: sw.value }))}
      anyColor={{ value: current, onChange: (v) => onChange(v) }}
    >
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
    </SwatchPicker>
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
        <span className="rgl-brandpreview__tabitem" style={{ background: `color-mix(in srgb, ${accent} 10%, var(--rgl-bg))` }}>
          Catalog
        </span>
      </div>
      <div className="rgl-brandpreview__body" aria-hidden="true">
        <span className="rgl-brandpreview__button" style={{ background: accent }}>
          Browse catalog
        </span>
        <span className="rgl-brandpreview__link" style={{ color: accent }}>
          A link
        </span>
      </div>
      <figcaption className="rgl-visually-hidden">Preview</figcaption>
    </figure>
  );
}

export interface SiteEditorProps {
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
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
      <div className="rgl-siteedit__cols">
        <div className="rgl-homefields">
          <TextField label="Site name" value={draft.name ?? ""} onChange={(name) => set({ name })} placeholder={fallbackName} />
          <BrandImageField label="Logo" value={draft.logo ?? ""} onChange={(logo) => set({ logo })} />
          <BrandImageField label="Tab icon" value={draft.favicon ?? ""} onChange={(favicon) => set({ favicon })} shape="icon" />
          <AccentPicker value={draft.accent} onChange={(accent) => set({ accent })} />
        </div>
        <BrandPreview brand={draft} fallbackName={fallbackName} />
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      <FormActions
        className="rgl-featurededit__actions"
        onCancel={() => setDraft(saved)}
        cancelDisabled={!dirty}
        disabled={!dirty || invalid}
        onSave={async () => {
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
      />
    </section>
  );
}

export interface SiteSettingsProps {
  /** What Home says until an administrator writes their own, for the placeholders and the preview. */
  homeDefaults?: HomeContent;
  /** Level of the section headings (Brand, Home page, Featured). Default 2. */
  headingLevel?: 2 | 3;
  /** The basemaps maps can open on (the map viewer's own list), for Maps. Default DEFAULT_BASEMAPS. */
  basemaps?: BasemapOption[];
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINK_OK = /^(https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|\/(?!\/)[^\s]*)$/i;

function profileProblems(p: OrganizationProfile): { email?: boolean; url?: boolean } {
  return {
    email: !!p.email?.trim() && !EMAIL_OK.test(p.email.trim()),
    url: !!p.url?.trim() && !/^https:\/\/[^\s]+$/i.test(p.url.trim()),
  };
}

/** The footer links as typed, without the empty rows. */
function footerOf(links: FooterLink[] | undefined): FooterLink[] {
  return (links ?? []).map((l) => ({ label: l.label.trim(), href: l.href.trim() })).filter((l) => l.label || l.href);
}

const sameBox = (a?: number[], b?: number[]) => !!a && !!b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) < 1e-9);

/**
 * Organization > Site in one short form (needs "portal:configure"): the brand (name, logo, tab icon, colour), the Home
 * page's words and switches, and what is featured. One skeleton while it loads, one Save for all of it. The page
 * previews the brand as you change it; Preview Home shows the Home page as a laptop would.
 */
export function SiteSettings({ homeDefaults, headingLevel = 2, basemaps = DEFAULT_BASEMAPS, className }: SiteSettingsProps): ReactElement | null {
  const { adapter, can, changed } = usePortal();
  const { catalog, collections } = usePortolan();
  const featured = usePortalQuery((a) => a.getFeatured(), []);
  const [draft, setDraft] = useState<Featured>({ items: [], groups: [] });
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  // The banner's times are edited as local date-times; everything else as stored.
  const editable = (f: Featured): Featured => ({ ...f, banner: bannerDraft(f.banner) });
  useEffect(() => {
    if (featured.data) setDraft(editable(featured.data));
  }, [featured.data]);
  const site = draft.site ?? {};
  const home = draft.home ?? {};
  const clean = siteBrandFields(site);
  const savedSite = siteBrandFields(featured.data?.site ?? {});
  const brandDirty = !!featured.data && JSON.stringify(clean) !== JSON.stringify(savedSite);
  const normal = (f: Featured, site: SiteBrand) =>
    JSON.stringify({ ...f, site, footer: footerOf(f.footer), banner: f.banner ? bannerToSave(f.banner) : undefined, groupItems: undefined });
  const dirty = !!featured.data && normal(draft, clean) !== normal(editable(featured.data), savedSite);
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
  const profile = draft.profile ?? {};
  const setProfile = (patch: Partial<OrganizationProfile>) => setDraft((d) => ({ ...d, profile: { ...d.profile, ...patch } }));
  const profileBad = profileProblems(profile);
  const mapDefs = draft.map ?? {};
  const setMap = (patch: Partial<MapDefaults>) => setDraft((d) => ({ ...d, map: { ...d.map, ...patch } }));
  const links = draft.footer ?? [];
  const setLinks = (footer: FooterLink[]) => setDraft((d) => ({ ...d, footer }));
  const linkBad = (l: FooterLink) => (!!l.label.trim() || !!l.href.trim()) && (!l.label.trim() || !LINK_OK.test(l.href.trim()));
  const footerBad = links.some(linkBad);
  const placed = collections.filter((c) => c.bbox && !isWebMap(c));
  const startAt = !mapDefs.bbox ? "" : (placed.find((c) => sameBox(c.bbox, mapDefs.bbox))?.id ?? "custom");
  const basemapTitle = basemaps.find((b) => b.id === mapDefs.basemap)?.title ?? basemaps[0]?.title;
  const banner = draft.banner ?? { message: "" };
  const bannerBad = Object.keys(bannerProblems(banner)).length > 0;
  const invalid =
    bannerBad ||
    imageBad ||
    footerBad ||
    !!profileBad.email ||
    !!profileBad.url ||
    [site.logo, site.favicon].some((v) => !!v?.trim() && !brandImageOk(v.trim()));
  const fallbackName = catalog?.title ?? "Catalog";

  const offered = catalog?.languages ?? [];
  const pickable = menuLanguages(INTERFACE_LANGUAGES, offered);
  const featuring = home.featured !== false;
  const sub = Math.min(headingLevel + 1, 4) as 3 | 4;
  const sections: FormSection[] = [
    {
      id: "banner",
      title: "Banner",
      preview: bannerSummary(banner),
      invalid: bannerBad,
      children: <BannerFields value={banner} onChange={(b) => setDraft((d) => ({ ...d, banner: b }))} />,
    },
    {
      id: "brand",
      title: "Brand",
      preview: site.name || fallbackName,
      invalid: [site.logo, site.favicon].some((v) => !!v?.trim() && !brandImageOk(v.trim())),
      children: (
        <div className="rgl-sitesettings__grid">
          <TextField label="Site name" value={site.name ?? ""} onChange={(name) => setSite({ name })} placeholder={fallbackName} />
          <AccentPicker value={site.accent} onChange={(accent) => setSite({ accent })} hex={false} hint={null} />
          <BrandImageField label="Logo" value={site.logo ?? ""} onChange={(logo) => setSite({ logo })} />
          <BrandImageField label="Tab icon" value={site.favicon ?? ""} onChange={(favicon) => setSite({ favicon })} shape="icon" />
        </div>
      ),
    },
    {
      id: "language",
      title: "Language",
      preview: site.language && site.language !== "auto" ? languageName({ code: site.language }) : "Visitor's browser",
      children: (
        <div className="rgl-sitesettings__grid">
          <Select
            label="Opens in"
            hint={
              offered.length > 1
                ? "For visitors who haven't picked a language: the interface and the catalog. Anything not translated keeps its own language."
                : "For visitors who haven't picked a language. The catalog is in one language; publish translated copies of it to offer more."
            }
            value={site.language ?? "auto"}
            onChange={(language) => setSite({ language })}
            options={[
              { value: "auto", label: "Visitor's browser" },
              ...pickable.map((l) => ({ value: l.code, label: languageName(l) })),
              ...(site.language && site.language !== "auto" && !pickable.some((l) => l.code === site.language)
                ? [{ value: site.language, label: site.language }]
                : []),
            ]}
          />
          <CheckboxGroup
            label="Interface languages in the menu"
            value={site.languages ?? INTERFACE_LANGUAGES.map((l) => l.code)}
            onChange={(codes) => codes.length && setSite({ languages: codes.length === INTERFACE_LANGUAGES.length ? undefined : codes })}
            options={INTERFACE_LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
          />
          <Switch
            label="Language menu in the site bar"
            checked={site.languageMenu !== false}
            onChange={(on) => setSite({ languageMenu: on ? undefined : false })}
          />
        </div>
      ),
    },
    {
      id: "organization",
      title: "Organization",
      preview: profile.name,
      invalid: !!profileBad.email || !!profileBad.url,
      children: (
        <div className="rgl-sitesettings__grid">
          <TextField label="Name" value={profile.name ?? ""} onChange={(name) => setProfile({ name })} placeholder="City of Example" />
          <TextField
            label="Contact email"
            value={profile.email ?? ""}
            onChange={(email) => setProfile({ email })}
            inputMode="email"
            placeholder="data@example.gov"
            status={profileBad.email ? "invalid" : "idle"}
            message={profileBad.email ? "Enter an address like data@example.gov." : undefined}
          />
          <TextField
            label="Website"
            value={profile.url ?? ""}
            onChange={(url) => setProfile({ url })}
            inputMode="url"
            placeholder="https://example.gov"
            status={profileBad.url ? "invalid" : "idle"}
            message={profileBad.url ? "Use an https:// address." : undefined}
          />
          <TextField label="Credit line" value={profile.credit ?? ""} onChange={(credit) => setProfile({ credit })} placeholder="Data: City of Example" />
        </div>
      ),
    },
    {
      id: "home",
      title: "Home page",
      preview: home.title || homeDefaults?.title || fallbackName,
      invalid: imageBad,
      children: (
        <>
          <div className="rgl-sitesettings__grid">
            <TextField label="Headline" value={home.title ?? ""} onChange={(title) => setHome({ title })} placeholder={homeDefaults?.title ?? fallbackName} />
            <TextField label="Tagline" value={home.tagline ?? ""} onChange={(tagline) => setHome({ tagline })} placeholder={homeDefaults?.tagline} />
            <TextField
              label="Background picture"
              value={home.image ?? ""}
              onChange={(image) => setHome({ image })}
              inputMode="url"
              placeholder="https://…"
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
            <Switch label="Featured groups" checked={featuring} onChange={(on) => setHome({ featured: on })} />
          </div>
          <div>
            <Button onClick={() => setPreviewing(true)} icon={<Eye size={16} aria-hidden="true" />}>
              Preview Home
            </Button>
          </div>
        </>
      ),
    },
    // Only while Home shows featured groups.
    ...(featuring
      ? [
          {
            id: "featured",
            title: "Featured groups",
            preview: draft.groups.length ? `${draft.groups.length} ${draft.groups.length === 1 ? "group" : "groups"}` : undefined,
            children: <FeaturedPicks value={draft} onChange={setDraft} headingLevel={sub} />,
          },
        ]
      : []),
    {
      id: "maps",
      title: "Maps",
      preview: [basemapTitle, mapDefs.units === "imperial" ? "Imperial" : "Metric"].filter(Boolean).join(" · "),
      children: (
        <div className="rgl-sitesettings__grid">
          <Select
            label="Basemap"
            value={mapDefs.basemap ?? basemaps[0]?.id ?? ""}
            onChange={(basemap) => setMap({ basemap })}
            options={basemaps.map((b) => ({ value: b.id, label: b.title }))}
          />
          <Select
            label="Opens on"
            value={startAt}
            onChange={(id) => setMap({ bbox: id ? (placed.find((c) => c.id === id)?.bbox as MapDefaults["bbox"]) : undefined })}
            options={[
              { value: "", label: "All the data" },
              ...(startAt === "custom" ? [{ value: "custom", label: "The area set before" }] : []),
              ...placed.map((c) => ({ value: c.id, label: c.title })),
            ]}
          />
          <SegmentedControl
            label="Units"
            options={[
              { value: "metric", label: "Metric" },
              { value: "imperial", label: "Imperial" },
            ]}
            value={mapDefs.units ?? "metric"}
            onChange={(units) => setMap({ units })}
          />
        </div>
      ),
    },
    {
      id: "footer",
      title: "Footer links",
      preview: footerOf(links)
        .map((l) => l.label)
        .filter(Boolean)
        .join(", "),
      invalid: footerBad,
      children: (
        <div className="rgl-footeredit">
          {links.map((l, i) => (
            <div key={i} className="rgl-footeredit__row">
              <TextField
                label="Label"
                value={l.label}
                onChange={(label) => setLinks(links.map((x, j) => (j === i ? { ...x, label } : x)))}
                placeholder="Privacy"
              />
              <TextField
                label="Address"
                value={l.href}
                onChange={(href) => setLinks(links.map((x, j) => (j === i ? { ...x, href } : x)))}
                inputMode="url"
                placeholder="https://example.gov/privacy"
                status={linkBad(l) && l.href.trim() ? "invalid" : "idle"}
                message={linkBad(l) && l.href.trim() ? "Use https://, mailto: or a path such as /terms." : undefined}
              />
              <IconButton
                label={`Remove ${l.label || "link"}`}
                icon={<X size={16} aria-hidden="true" />}
                className="rgl-footeredit__remove"
                onClick={() => setLinks(links.filter((_, j) => j !== i))}
              />
            </div>
          ))}
          {links.length < 6 ? (
            <div>
              <Button onClick={() => setLinks([...links, { label: "", href: "" }])} icon={<Plus size={16} aria-hidden="true" />}>
                Add link
              </Button>
            </div>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className={cls}>
      <H className="rgl-visually-hidden">Site settings</H>
      <FormSections sections={sections} headingLevel={sub} />
      {error ? <Notice kind="error">{error}</Notice> : null}
      <FormActions
        className="rgl-sitesettings__actions"
        onCancel={() => featured.data && setDraft(editable(featured.data))}
        cancelDisabled={!dirty}
        disabled={!dirty || invalid}
        onSave={async () => {
          setError(null);
          try {
            const { groupItems: _shown, banner: draftBanner, ...rest } = draft;
            void _shown;
            const prof = Object.fromEntries(Object.entries(rest.profile ?? {}).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
            await adapter.setFeatured({
              ...rest,
              site: clean,
              profile: prof,
              map: rest.map ?? {},
              footer: footerOf(rest.footer),
              banner: bannerToSave(draftBanner ?? { message: "" }),
            });
            previewSiteBrand(null);
            changed();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            throw e;
          }
        }}
      />
      {previewing ? (
        <Dialog open onClose={() => setPreviewing(false)} heading="Home page preview" size="lg" className="rgl-sitesettings__preview">
          <HomePreview home={home} defaults={homeDefaults} />
        </Dialog>
      ) : null}
    </div>
  );
}
