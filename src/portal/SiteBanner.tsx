import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { Banner } from "../ui/Banner";
import { useSiteFeatured } from "./brand";
import { useOptionalPortal } from "./PortalContext";
import type { BannerContent } from "./types";

// The banner last seen on this device, so a return visit draws it with the page instead of pushing the page down a
// moment later. And the one this device closed, by its words, so a new message shows again.
const CACHE = "regolith:site-banner";
const DISMISSED = "regolith:site-banner-dismissed";

/** A short fingerprint of what the banner says: a changed message, tone, link or window counts as a new banner. */
export function bannerKey(b: BannerContent): string {
  const s = JSON.stringify([b.message, b.tone ?? "info", b.link?.label ?? "", b.link?.href ?? "", b.starts ?? "", b.ends ?? ""]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Whether a banner is on and inside its showing window at `now` (ms). */
export function bannerShowing(b: BannerContent | null | undefined, now: number = Date.now()): b is BannerContent {
  if (!b?.enabled || !b.message?.trim()) return false;
  if (b.starts && Date.parse(b.starts) > now) return false;
  if (b.ends && Date.parse(b.ends) <= now) return false;
  return true;
}

function read(key: string): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (typeof localStorage === "undefined") return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the banner just waits for the portal next time, and a closed one comes back on reload.
  }
}
function cached(): BannerContent | null {
  try {
    const v = JSON.parse(read(CACHE) ?? "null") as BannerContent | null;
    return v && typeof v === "object" && typeof v.message === "string" ? v : null;
  } catch {
    return null;
  }
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface SiteBannerProps {
  /** Run the text the full width of the window (a full-screen map). */
  fluid?: boolean;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The organization's banner (Organization > Site > Banner) under the site bar on every page, while it is on and inside
 * its showing window. People can close it when the administrator allows; it returns when its words change. SiteBar
 * draws it, so apps rarely place it themselves. Its height is published as `--rgl-sitebanner-h` on the root element,
 * so a one-screen page (Home) can still fit the window. Without a portal, the banner comes from the app's `site` prop or
 * the catalog's `"regolith:viewer".site`.
 */
export function SiteBanner({ fluid, className }: SiteBannerProps): ReactElement | null {
  const portal = useOptionalPortal();
  const featured = useSiteFeatured();
  const [early] = useState(() => (portal ? cached() : null));
  const [now, setNow] = useState(() => Date.now());
  const [dismissed, setDismissed] = useState(() => read(DISMISSED));
  // Without a portal, the banner from the app's `site` prop or the catalog.
  const banner = featured ? (featured.banner ?? null) : early;
  const ref = useRef<HTMLDivElement>(null);

  // Remember what everyone sees; an administrator's draft (off) is not for this device's next visit.
  useEffect(() => {
    if (featured && portal) write(CACHE, featured.banner?.enabled ? JSON.stringify(featured.banner) : null);
  }, [featured, portal]);

  // Wake at the next edge of the showing window, so an open page picks up a start or an end without a reload.
  useEffect(() => setNow(Date.now()), [banner]);
  useEffect(() => {
    if (!banner?.enabled) return;
    const at = Date.now();
    const edges = [banner.starts, banner.ends].map((t) => (t ? Date.parse(t) : NaN)).filter((t) => Number.isFinite(t) && t > at);
    if (!edges.length) return;
    const wait = Math.min(Math.min(...edges) - at + 250, 60 * 60 * 1000);
    const timer = setTimeout(() => setNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [banner, now]);

  const key = banner ? bannerKey(banner) : "";
  const shown = bannerShowing(banner, now) && !(banner.dismissible !== false && dismissed === key);

  useIsoLayoutEffect(() => {
    const root = typeof document === "undefined" ? null : document.documentElement;
    const el = ref.current;
    if (!root) return;
    if (!shown || !el) {
      root.style.removeProperty("--rgl-sitebanner-h");
      return;
    }
    const set = () => root.style.setProperty("--rgl-sitebanner-h", `${el.getBoundingClientRect().height}px`);
    set();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(set);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty("--rgl-sitebanner-h");
    };
  }, [shown]);

  if (!shown) return null;
  return (
    <div ref={ref} className={["rgl-sitebanner", className].filter(Boolean).join(" ")}>
      <Banner
        tone={banner.tone}
        link={banner.link}
        fluid={fluid}
        onDismiss={
          banner.dismissible !== false
            ? () => {
                write(DISMISSED, key);
                setDismissed(key);
              }
            : undefined
        }
      >
        {banner.message}
      </Banner>
    </div>
  );
}
