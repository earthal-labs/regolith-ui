// The site's own name, logo, favicon and accent colour (SiteBrand), as pure functions the engine and the React side share.
import type { SiteBrand } from "./types";

/** Largest logo or favicon kept inline as a data: address, in characters (about 30 KB of file). Bigger ones need an address. */
export const BRAND_DATA_URL_MAX = 40_000;

const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[a-z0-9+/]+=*$/i;

/** A logo or favicon the site may show: https, a path on this site, or a small inline image (png, jpeg, gif, webp, svg). */
export function brandImageOk(src: string | undefined): boolean {
  if (!src) return false;
  if (/^https:\/\//i.test(src) || /^\.{0,2}\/(?!\/)/.test(src)) return src.length <= 2000;
  return src.length <= BRAND_DATA_URL_MAX && DATA_IMAGE.test(src);
}

/** A colour the accent may be: #rrggbb. */
export function brandColorOk(color: string | undefined): boolean {
  return !!color && /^#[0-9a-f]{6}$/i.test(color);
}

/** Only the fields the editor knows: short plain text, safe image addresses, a #rrggbb colour and a language tag. */
export function siteBrandFields(input: SiteBrand | undefined): SiteBrand {
  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const image = (v: unknown) => {
    const s = typeof v === "string" ? v.trim() : "";
    return brandImageOk(s) ? s : undefined;
  };
  const color = typeof input?.accent === "string" ? input.accent.trim().toLowerCase() : "";
  const out: SiteBrand = {
    name: text(input?.name, 80),
    logo: image(input?.logo),
    favicon: image(input?.favicon),
    accent: brandColorOk(color) ? color : undefined,
    // "auto" or a language tag (letters, digits and hyphens, as RFC 5646 allows).
    language: typeof input?.language === "string" && /^(auto|[a-z]{2,3}(-[a-z0-9]{2,8})*)$/i.test(input.language.trim()) ? input.language.trim() : undefined,
    languageMenu: input?.languageMenu === false ? false : undefined,
    languages: Array.isArray(input?.languages)
      ? (() => {
          const tags = input.languages.filter((l): l is string => typeof l === "string" && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(l)).slice(0, 40);
          return tags.length ? tags : undefined;
        })()
      : undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as SiteBrand;
}

type Rgb = [number, number, number];

function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hex([r, g, b]: Rgb): string {
  return (
    "#" +
    [r, g, b]
      .map((v) =>
        Math.round(Math.min(255, Math.max(0, v)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** Mix `a` towards `b` by `t` (0 = a, 1 = b). */
function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function luminance([r, g, b]: Rgb): number {
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** WCAG contrast ratio of two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(rgb(a)), luminance(rgb(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/**
 * The accent as the site uses it: the chosen colour, darkened just enough to reach 4.5:1 against white, because the
 * accent is both link text on white and the background of white button text.
 */
export function readableAccent(color: string): string {
  let c = rgb(color);
  for (let i = 0; i < 40 && contrastRatio(hex(c), "#ffffff") < 4.5; i++) c = mix(c, BLACK, 0.05);
  return hex(c);
}

/**
 * The custom properties a brand colour sets: accent, its hover and soft fills, the focus ring, and the Home band's
 * gradient, all from one colour. Empty when no colour is chosen, so the stylesheet's defaults stay.
 */
export function brandColorVars(color: string | undefined): Record<string, string> {
  if (!brandColorOk(color)) return {};
  const accent = readableAccent(color!);
  const a = rgb(accent);
  return {
    "--rgl-accent": accent,
    "--rgl-accent-text": "#ffffff",
    "--rgl-accent-hover": hex(mix(a, BLACK, 0.2)),
    "--rgl-accent-soft": hex(mix(a, WHITE, 0.9)),
    "--rgl-focus": accent,
    "--rgl-info-soft": hex(mix(a, WHITE, 0.9)),
    "--rgl-info-line": hex(mix(a, WHITE, 0.75)),
    "--rgl-hero-bg": `radial-gradient(120% 140% at 85% 0%, ${accent} 0%, ${hex(mix(a, BLACK, 0.45))} 38%, ${hex(mix(a, BLACK, 0.78))} 78%)`,
    "--rgl-hero-muted": hex(mix(a, WHITE, 0.8)),
  };
}
