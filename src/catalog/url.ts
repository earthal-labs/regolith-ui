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
