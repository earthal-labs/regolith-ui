import { useEffect, useState, useSyncExternalStore } from "react";
import { brandColorVars, brandImageOk } from "./brandCore";
import { useStaticSite } from "./StaticSite";
import { useOptionalPortal } from "./PortalContext";
import type { FeaturedContent, PortalAdapter, SiteBrand } from "./types";

// A deploy may read this key before its scripts load, to put the site's name and icon on the tab at once (Regolith's
// brand-early.js). It then keeps the page's own title in <html data-rgl-title>, and the icon's in the link's
// data-rgl-href and data-rgl-type, as useApplySiteBrand does. Change the key or shape only with the deploys that read it.
const BRAND_CACHE = "regolith:site-brand";

/** The brand last seen on this device, so a return visit shows the right name and colour at once. */
function cachedBrand(): SiteBrand | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(BRAND_CACHE);
    const v = raw ? (JSON.parse(raw) as SiteBrand) : null;
    if (!v || typeof v !== "object") return null;
    const str = (x: unknown) => (typeof x === "string" ? x : undefined);
    return { name: str(v.name), logo: str(v.logo), favicon: str(v.favicon), accent: str(v.accent) };
  } catch {
    return null;
  }
}

function rememberBrand(brand: SiteBrand) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(BRAND_CACHE, JSON.stringify(brand));
  } catch {
    // Storage full or blocked: the next visit waits for the portal instead.
  }
}

// One request per portal and change, however many bars and pages ask.
const requests = new WeakMap<PortalAdapter, { version: number; promise: Promise<FeaturedContent> }>();
function featuredOnce(adapter: PortalAdapter, version: number): Promise<FeaturedContent> {
  const hit = requests.get(adapter);
  if (hit && hit.version === version) return hit.promise;
  const promise = adapter.getFeatured();
  requests.set(adapter, { version, promise });
  promise.catch(() => requests.delete(adapter));
  return promise;
}

// An administrator's unsaved draft, shown on the live page while they edit (SiteEditor sets it).
let preview: SiteBrand | null = null;
const listeners = new Set<() => void>();
/** Show a draft brand on this page until cleared (null). For editors; nothing is saved. */
export function previewSiteBrand(brand: SiteBrand | null) {
  preview = brand;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/**
 * The site's brand an administrator set on Organization > Site (name, logo, favicon, accent), or `{}` without a
 * portal. While the portal answers, `loading` is true and the brand is the one last seen on this device, if any.
 */
export function useSiteBrand(): { brand: SiteBrand; loading: boolean } {
  const portal = useOptionalPortal();
  const adapter = portal?.adapter;
  const version = portal?.version ?? 0;
  const [cached] = useState(() => (adapter ? cachedBrand() : null));
  const [state, setState] = useState<{ brand: SiteBrand | null; loading: boolean }>({ brand: null, loading: !!adapter });
  const draft = useSyncExternalStore(
    subscribe,
    () => preview,
    () => null,
  );
  const fallback = useStaticSite()?.site ?? null;
  useEffect(() => {
    if (!adapter) return setState({ brand: null, loading: false });
    let live = true;
    featuredOnce(adapter, version)
      .then((f) => {
        const brand = f.site ?? {};
        rememberBrand(brand);
        if (live) setState({ brand, loading: false });
      })
      .catch(() => live && setState({ brand: null, loading: false }));
    return () => {
      live = false;
    };
  }, [adapter, version]);
  if (draft) return { brand: draft, loading: false };
  // No portal: the site's settings come from the app's props or the catalog.
  if (!adapter) return { brand: fallback ?? {}, loading: false };
  if (state.loading) return cached ? { brand: cached, loading: false } : { brand: {}, loading: true };
  return { brand: state.brand ?? {}, loading: false };
}

const applied = new Set<string>();
let originalTitle: string | null = null;

/**
 * Puts the brand on the document: the browser tab's title and icon, and the accent colour's custom properties on
 * :root. The site bar calls it, so every page that has one follows the brand.
 */
export function useApplySiteBrand(brand: SiteBrand, name: string | undefined) {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (originalTitle === null) originalTitle = document.documentElement.dataset.rglTitle ?? document.title;
    document.title = brand.name && name ? name : originalTitle;
  }, [brand.name, name]);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'));
    if (!brandImageOk(brand.favicon)) {
      // Back to the page's own icon (after a draft is dropped or the brand's icon removed).
      for (const link of links) {
        if (link.dataset.rglHref === undefined) continue;
        link.href = link.dataset.rglHref;
        if (link.dataset.rglType) link.type = link.dataset.rglType;
      }
      return;
    }
    if (!links.length) {
      const link = document.createElement("link");
      link.rel = "icon";
      link.dataset.rglHref = "";
      document.head.appendChild(link);
      links.push(link);
    }
    for (const link of links) {
      if (link.dataset.rglHref === undefined) {
        link.dataset.rglHref = link.getAttribute("href") ?? "";
        link.dataset.rglType = link.type;
      }
      link.removeAttribute("type");
      link.href = brand.favicon!;
    }
  }, [brand.favicon]);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement.style;
    const vars = brandColorVars(brand.accent);
    for (const k of applied) if (!(k in vars)) root.removeProperty(k);
    applied.clear();
    for (const [k, v] of Object.entries(vars)) {
      root.setProperty(k, v);
      applied.add(k);
    }
  }, [brand.accent]);
}

/**
 * The site's public settings (FeaturedContent: profile, map defaults, footer links) from the portal, with one request
 * shared with the site brand. Without a portal, the settings from the app's `site` prop or the catalog
 * (`"regolith:viewer".site`). Null when there are none, while loading, or when they can't be read.
 */
export function useSiteFeatured(): FeaturedContent | null {
  return useSiteFeaturedState() ?? null;
}

/** Like `useSiteFeatured`, but undefined while a portal's settings are still loading. */
export function useSiteFeaturedState(): FeaturedContent | null | undefined {
  const fallback = useStaticSite();
  const portal = useOptionalPortal();
  const adapter = portal?.adapter;
  const version = portal?.version ?? 0;
  const [state, setState] = useState<{ adapter: unknown; featured: FeaturedContent | null } | null>(null);
  useEffect(() => {
    if (!adapter) return;
    let live = true;
    featuredOnce(adapter, version)
      .then((f) => live && setState({ adapter, featured: f }))
      .catch(() => live && setState({ adapter, featured: null }));
    return () => {
      live = false;
    };
  }, [adapter, version]);
  if (!adapter) return fallback;
  return state && state.adapter === adapter ? state.featured : undefined;
}
