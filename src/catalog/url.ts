/** Resolve `href` against the URL of the JSON file that contained it. Absolute hrefs pass through. */
export function resolveHref(href: string, base: string): string {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

/** Resolve a MapLibre source URL that may carry a protocol prefix such as `pmtiles://` or `cog://`. */
export function resolveSourceUrl(url: string, base: string): string {
  const match = /^(pmtiles|cog):\/\/(.*)$/.exec(url);
  if (match) {
    const [, protocol, rest] = match;
    return `${protocol}://${resolveHref(rest!, base)}`;
  }
  return resolveHref(url, base);
}

const LINK_SCHEMES = new Set(["http:", "https:", "mailto:", "s3:", "gs:"]);

/**
 * `url` if it is safe to put in a link's href, else undefined. Catalog text comes from whoever publishes the catalog, so
 * a `javascript:` or `data:` href in it must never become a clickable link (React 19 blocks `javascript:`, React 18
 * doesn't). Allows web, mail and cloud storage URLs, and relative ones.
 */
export function safeHref(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed)?.[1];
  if (!scheme) return trimmed;
  return LINK_SCHEMES.has(`${scheme.toLowerCase()}:`) ? trimmed : undefined;
}
