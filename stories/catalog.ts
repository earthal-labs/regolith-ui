import type { StartView } from "../src";

const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env;

/** A catalog URL from the environment, resolved against the page so the public gallery can use paths like `demo/catalog.json`. */
const fromEnv = (value: string | undefined): string | undefined =>
  value ? new URL(value, typeof document === "undefined" ? "http://localhost/" : document.baseURI).href : undefined;

/**
 * The catalog the stories use. Defaults to the public Portolan reference catalog;
 * set STORYBOOK_CATALOG_URL to point the stories at your own. The public gallery serves its own copy (`pnpm build-gallery`).
 */
export const CATALOG_URL: string =
  fromEnv(env.STORYBOOK_CATALOG_URL) ?? "https://data.source.coop/portolan-mirrors/portolan-spec-examples/portolan-reference/main/catalog.json";

/**
 * Where the stories about the reference catalog's United States counties open (the `view` of a provider or template).
 * Left to itself a map opens on the area of the catalog's data, which here runs from San Francisco to Europe.
 */
export const US_VIEW: StartView = { center: [-98, 39], zoom: 3 };

/**
 * A dated catalog for the time-series stories (items per time step, a joined per-time table). Unset by default:
 * set STORYBOOK_TS_CATALOG_URL to one. `node scripts/make-time-catalog.mjs` builds a synthetic one (see README, Develop),
 * and the public gallery ships one.
 */
export const TS_CATALOG_URL: string | undefined = fromEnv(env.STORYBOOK_TS_CATALOG_URL);
