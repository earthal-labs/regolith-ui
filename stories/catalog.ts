/**
 * The catalog the stories use. Defaults to the public Portolan reference catalog;
 * set STORYBOOK_CATALOG_URL to point the stories at your own.
 */
export const CATALOG_URL: string =
  (import.meta as unknown as { env: Record<string, string | undefined> }).env.STORYBOOK_CATALOG_URL ??
  "https://data.source.coop/portolan-mirrors/portolan-spec-examples/portolan-reference/main/catalog.json";
