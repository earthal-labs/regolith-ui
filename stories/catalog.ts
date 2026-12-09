/**
 * The catalog the stories use. Defaults to the public Portolan reference catalog;
 * set STORYBOOK_CATALOG_URL to point the stories at your own.
 */
export const CATALOG_URL: string =
  (import.meta as unknown as { env: Record<string, string | undefined> }).env.STORYBOOK_CATALOG_URL ??
  "https://data.source.coop/portolan-mirrors/portolan-spec-examples/portolan-reference/main/catalog.json";

/**
 * A dated catalog for the time-series stories (items per time step, a joined per-time table). Unset by default:
 * set STORYBOOK_TS_CATALOG_URL to one. `node scripts/make-time-catalog.mjs` builds a synthetic one (see README, Develop).
 */
export const TS_CATALOG_URL: string | undefined = (import.meta as unknown as { env: Record<string, string | undefined> }).env.STORYBOOK_TS_CATALOG_URL;
