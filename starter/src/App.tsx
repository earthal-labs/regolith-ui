import { CatalogPortalApp, type FetchLike } from "@earthal-labs/regolith-ui";
import { SITE } from "./config";

export interface AppProps {
  catalogUrl: string;
  /** For tests: read the catalog some other way. */
  fetch?: FetchLike;
}

/**
 * The whole site: Home, the dataset catalog, item pages and the map, from one Portolan catalog. There is no backend, so
 * sign-in, sharing, Add Data and the Organization pages don't appear. Everything else is set in ./config.ts or in the
 * catalog's own "regolith:viewer" settings.
 */
export function App({ catalogUrl, fetch }: AppProps) {
  return <CatalogPortalApp catalogUrl={catalogUrl} fetch={fetch} home syncUrl site={SITE} />;
}
