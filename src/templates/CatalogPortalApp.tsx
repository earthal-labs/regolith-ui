import { ArrowLeft } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { FetchLike } from "../catalog/load";
import { CollectionGallery } from "../components/CollectionGallery";
import { FeatureInfo } from "../components/FeatureInfo";
import { CollectionLayer } from "../components/layers";
import { Legend } from "../components/Legend";
import { Map } from "../components/Map";
import { PortolanProvider, usePortolan } from "../context/PortolanContext";
import { ItemDetails } from "../data/ItemDetails";
import { MapOverlay } from "../layout/MapOverlay";
import { HeaderBar, Shell } from "../layout/Shell";
import { AuthProvider, useAuthFetch, type AuthAdapter } from "../auth/AuthContext";
import { UserMenu } from "../auth/components";

export interface CatalogPortalAppProps {
  catalogUrl: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  logo?: ReactNode;
  /** Open on this collection's item page instead of the gallery. */
  initialItem?: string;
  fetch?: FetchLike;
  /**
   * Sign-in for restricted datasets (see AuthAdapter). Adds a user menu, lock badges, and sends the
   * session with catalog requests. The server must still enforce access.
   */
  auth?: AuthAdapter;
}

type View = { page: "gallery" } | { page: "item"; id: string } | { page: "map"; id: string };

function Portal({ title, subtitle, logo, initialItem, auth }: Omit<CatalogPortalAppProps, "catalogUrl" | "fetch">) {
  const { catalog, setVisible, visible, getCollection } = usePortolan();
  const [view, setView] = useState<View>(initialItem ? { page: "item", id: initialItem } : { page: "gallery" });
  const go = (next: View) => {
    if (next.page === "map") {
      visible.filter((v) => v !== next.id).forEach((v) => setVisible(v, false));
      setVisible(next.id, true);
    }
    setView(next);
    if (typeof window !== "undefined") window.scrollTo?.(0, 0);
  };
  const back =
    view.page === "gallery" ? null : (
      <button type="button" className="rgl-button rgl-button--quiet" onClick={() => go(view.page === "map" ? { page: "item", id: view.id } : { page: "gallery" })}>
        <ArrowLeft size={16} aria-hidden="true" /> {view.page === "map" ? "Item details" : "All datasets"}
      </button>
    );
  const header = (
    <HeaderBar
      title={title ?? catalog?.title ?? "Data"}
      subtitle={subtitle}
      logo={logo}
      actions={
        back || auth ? (
          <>
            {back}
            {auth ? <UserMenu /> : null}
          </>
        ) : null
      }
    />
  );

  if (view.page === "map") {
    return (
      <Shell header={header}>
        <Map label="Dataset map" bounds={getCollection(view.id)?.bbox}>
          <CollectionLayer collectionId={view.id} />
          <FeatureInfo />
          <MapOverlay position="top-left">
            <Legend headingLevel={2} />
          </MapOverlay>
        </Map>
      </Shell>
    );
  }
  return (
    <div className="rgl-portal">
      <header className="rgl-shell__header">{header}</header>
      <main className="rgl-portal__main">
        {view.page === "gallery" ? (
          <CollectionGallery headingLevel={2} onOpen={(c) => go({ page: "item", id: c.id })} />
        ) : (
          <ItemDetails collectionId={view.id} headingLevel={2} onOpenInMap={() => go({ page: "map", id: view.id })} />
        )}
      </main>
    </div>
  );
}

/**
 * A data portal: a gallery of the catalog's datasets, an item page for each (overview, fields, data, files,
 * and URLs for desktop GIS), and a map view. The pattern for publishing a catalog to the public.
 */
export function CatalogPortalApp({ auth, ...rest }: CatalogPortalAppProps) {
  if (!auth) return <PortalData {...rest} />;
  return (
    <AuthProvider adapter={auth}>
      <PortalData {...rest} auth={auth} />
    </AuthProvider>
  );
}

function PortalData({ catalogUrl, fetch, ...rest }: CatalogPortalAppProps) {
  const authFetch = useAuthFetch();
  return (
    <PortolanProvider catalogUrl={catalogUrl} fetch={fetch ?? (rest.auth ? authFetch : undefined)}>
      <Portal {...rest} />
    </PortolanProvider>
  );
}
