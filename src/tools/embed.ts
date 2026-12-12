import { formatHash, parseHash } from "./ShareLink";

/** What an embedded map opens on. */
export interface EmbedState {
  zoom?: number;
  lat?: number;
  lng?: number;
  layers?: string[];
  time?: string;
  /** Show the legend (default true). */
  legend?: boolean;
}

/** The embed page's URL for a view: `base#map=zoom/lat/lng&layers=...&time=...&legend=0`. Any hash already on `base` is replaced. */
export function embedUrl(base: string, state: EmbedState): string {
  const hash = formatHash(state);
  const extra = state.legend === false ? "legend=0" : "";
  const joined = hash === "#" ? (extra ? `#${extra}` : "") : extra ? `${hash}&${extra}` : hash;
  return base.replace(/#.*$/, "") + joined;
}

/** Read an embed page's hash: the shared view (see UrlStateSync) plus `legend=0`. */
export function parseEmbedHash(hash: string): EmbedState {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return { ...parseHash(hash), legend: params.get("legend") !== "0" };
}

export interface EmbedSnippetOptions {
  /** The embed page's URL, usually from `embedUrl`. */
  src: string;
  /** The frame's accessible name, e.g. "Map of county temperature". Required by screen readers. */
  title: string;
  /** A number (pixels) or a CSS length such as "100%". Default "100%". */
  width?: number | string;
  /** Pixels or a CSS length. Default 450. */
  height?: number | string;
}

const attr = (value: string): string => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const size = (value: number | string): string => (typeof value === "number" ? `${Math.round(value)}px` : value);
const SAFE_LENGTH = /^(\d+(\.\d+)?)(px|%|rem|em|vh|vw)?$/;

/**
 * The HTML to paste into another site to show the map: an iframe with a title, lazy loading, no border, and fullscreen
 * allowed. Only http(s) and relative URLs are accepted, and sizes must be plain lengths, so nothing else gets into the page.
 */
export function embedSnippet({ src, title, width = "100%", height = 450 }: EmbedSnippetOptions): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) && !/^https?:/i.test(src)) throw new Error("An embed URL must be http(s) or relative.");
  const w = size(width);
  const h = size(height);
  if (!SAFE_LENGTH.test(w) || !SAFE_LENGTH.test(h)) throw new Error("Embed sizes must be lengths such as 640, 100% or 30rem.");
  return `<iframe src="${attr(src)}" title="${attr(title)}" style="border:0;width:${w};height:${h};max-width:100%" loading="lazy" allow="fullscreen"></iframe>`;
}
