import type { BannerContent, FeaturedContent, FooterLink, HomeContent, MapDefaults, OrganizationProfile, SiteBrand } from "../portal/types";
import { siteBrandFields } from "../portal/brandCore";
import { cleanBasemapSpecs } from "./basemaps";

/**
 * A site's settings without a backend: what a portal keeps on Organization > Site (name and logo, language, Home,
 * featured datasets, footer links, banner, map defaults), set in a template's `site` prop or the catalog's
 * `"regolith:viewer".site`. The same JSON as the portal's featured record, so a site can move between the two.
 */
export interface SiteContent {
  /** Featured datasets (collection ids), in order. */
  items?: string[];
  home?: HomeContent;
  site?: SiteBrand;
  profile?: OrganizationProfile;
  map?: MapDefaults;
  footer?: FooterLink[];
  banner?: BannerContent;
}

type Json = Record<string, unknown>;
const MAX_TEXT = 500;

const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);
const text = (v: unknown, max = MAX_TEXT): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

/** Copy the keys whose cleaned value isn't undefined. */
function pick<T>(fields: { [K in keyof T]?: unknown }): T | undefined {
  const out = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as T;
  return Object.keys(out as object).length ? out : undefined;
}

function link(v: unknown): FooterLink | undefined {
  const o = obj(v);
  const label = text(o?.label, 80);
  const href = text(o?.href, 2000);
  return label && href ? { label, href } : undefined;
}

function strings(v: unknown, max: number): string[] | undefined {
  return Array.isArray(v) ? v.flatMap((x) => text(x, 200) ?? []).slice(0, max) : undefined;
}

/**
 * Read site settings from untrusted JSON (a catalog), keeping only known fields of the right type, so a catalog can't
 * break the page. Addresses are still checked where they are used (links through `safeHref`, images by the components).
 */
export function cleanSiteContent(input: unknown): SiteContent | undefined {
  const o = obj(input);
  if (!o) return undefined;
  const home = obj(o.home);
  const site = obj(o.site);
  const profile = obj(o.profile);
  const map = obj(o.map);
  const banner = obj(o.banner);
  const bbox = Array.isArray(map?.bbox) && map.bbox.length === 4 && map.bbox.every((n) => typeof n === "number" && Number.isFinite(n)) ? map.bbox : undefined;
  const basemaps = map && "basemaps" in map ? cleanBasemapSpecs(map.basemaps) : undefined;
  const align = home?.align === "start" || home?.align === "center" ? home.align : undefined;
  const units = map?.units === "metric" || map?.units === "imperial" ? map.units : undefined;
  const tone = banner?.tone === "info" || banner?.tone === "warning" || banner?.tone === "critical" ? banner.tone : undefined;
  const message = text(banner?.message, 280);
  return pick<SiteContent>({
    items: strings(o.items, 50),
    home: pick<HomeContent>({
      title: text(home?.title, 120),
      tagline: text(home?.tagline, 300),
      image: text(home?.image, 2000),
      align,
      search: bool(home?.search),
      featured: bool(home?.featured),
    }),
    // The same rules as a brand saved on Organization > Site (safe pictures, a readable name).
    site: site ? pick<SiteBrand>(siteBrandFields(site as SiteBrand)) : undefined,
    profile: pick<OrganizationProfile>({
      name: text(profile?.name, 200),
      email: text(profile?.email, 200),
      url: text(profile?.url, 2000),
      credit: text(profile?.credit),
    }),
    map: pick<MapDefaults>({
      basemap: text(map?.basemap, 100),
      basemaps: basemaps?.length ? basemaps : undefined,
      allowOnlineBasemaps: bool(map?.allowOnlineBasemaps),
      bbox: bbox as MapDefaults["bbox"],
      units,
    }),
    footer: Array.isArray(o.footer) ? o.footer.flatMap((l) => link(l) ?? []).slice(0, 12) : undefined,
    banner: message
      ? pick<BannerContent>({
          message,
          // Without a backend there's no switch to flip: a banner written here is on unless it says otherwise.
          enabled: bool(banner?.enabled) ?? true,
          tone,
          link: link(banner?.link),
          starts: text(banner?.starts, 40),
          ends: text(banner?.ends, 40),
          dismissible: bool(banner?.dismissible),
        })
      : undefined,
  });
}

/** Site settings as the portal's featured record, for the hooks that read either. Later sources win, key by key. */
export function siteFeatured(...sources: (SiteContent | undefined)[]): FeaturedContent | null {
  const present = sources.filter((s): s is SiteContent => !!s);
  if (!present.length) return null;
  const merged: SiteContent = Object.assign({}, ...present);
  return { ...merged, items: merged.items ?? [], groups: [] };
}
