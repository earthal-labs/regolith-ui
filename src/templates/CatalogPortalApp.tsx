import { MoreHorizontal, Plus, Share2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { viewerConfig } from "../catalog/viewer";
import { usePortolan } from "../context/PortolanContext";
import { DataCatalog } from "../discovery/DataCatalog";
import { ItemDetails, ItemSkeleton } from "../data/ItemDetails";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Dropdown, type MenuItem } from "../ui/Dropdown";
import { AppProviders, SiteBar, SiteBasemaps, type AppBaseProps, type SiteLink } from "./AppFrame";
import { MapWorkbench } from "./MapWorkbench";
import { useSiteNav, type PortalSection } from "./site";
import { HomePage, useHomeText } from "../portal/home";
import { AccountSettings } from "../portal/settings";
import { safeHref } from "../catalog/url";
import { MyContent } from "../portal/content";
import { GroupPage } from "../portal/GroupPage";
import { GroupsBrowser } from "../portal/groups";
import { OrganizationPage, type OrganizationSection } from "../portal/organization";
import { PortalProvider, useOptionalPortal, usePortal, usePortalQuery } from "../portal/PortalContext";
import { canEditItem } from "../portal/privileges";
import { ShareDialog } from "../portal/ShareDialog";
import { FileLinksAction } from "../portal/fileLinks";
import { SiteFooter } from "../portal/SiteFooter";
import { ErrorPage, type ErrorPageSubject } from "../portal/ErrorPage";
import type { ErrorPageKind, HomeContent, HomeDefaults, PortalAdapter } from "../portal/types";
import type { BasemapOption } from "../tools/BasemapGallery";
import { formatHash } from "../tools/ShareLink";
import { isWebMap, webMapOf, type WebMap } from "../catalog/webmap";
import { itemDetailsOf } from "../portal/itemDetails";
import { ItemDetailsEditor } from "../portal/itemEditor";
import { ChangeOwnerDialog } from "../portal/ChangeOwnerDialog";
import { WebMapItem } from "../webmap/WebMapItem";
import { WebMapSessionProvider } from "../webmap/session";
import { Button, ButtonLink } from "../ui/Button";
import { useT } from "../i18n/I18n";
import { textIn } from "../i18n/core";

export interface CatalogPortalAppProps extends AppBaseProps {
  /** Open on this collection's item page instead of the gallery. */
  initialItem?: string;
  /**
   * Keep the page in the URL hash (`#item=<id>`, `#map=<id>`) so links work and the browser's Back button
   * moves between pages. Default true.
   */
  syncUrl?: boolean;
  /**
   * More tabs in the portal's top bar, after Catalog and Map: other pages of your app, such as
   * `{ label: "About", href: "./about.html" }`. Plain links, so they work without this app. For a map page, use `mapHref`.
   */
  links?: SiteLink[];
  /**
   * The portal backend (members, groups, sharing, featured content). With it the portal gains Groups, My content and
   * Organization pages, featured rows on the catalog, and Share on item pages for people who may share. Pages a
   * person's role can't use are left out of the bar.
   */
  portal?: PortalAdapter;
  /**
   * Where "Add data" goes (e.g. an Add Data wizard). The button shows on Datasets and My content, only to people whose
   * role may add content ("content:create"), so it needs `portal`.
   */
  addHref?: string;
  /**
   * Where "Upload new version" on a dataset's page goes, e.g. `(id) => "./add.html?update=" + encodeURIComponent(id)`. It shows
   * in the page's More menu to people who may edit the dataset and add content.
   */
  updateHref?: (datasetId: string) => string;
  /** Where the map (CatalogExplorerApp) is, e.g. "./map.html". The bar then has a Map tab that leads there. */
  mapHref?: string;
  /**
   * The Map tab, after Catalog, for a site with a map page (`mapHref`). Default true; `false` leaves it out (pass the
   * same to the map and your own pages), for a site that lists the map page among its own `links`.
   */
  mapTab?: boolean;
  /**
   * Open on a Home page: a one-screen landing page an administrator designs (title, tagline, picture, featured
   * datasets), designed on the Organization page. The catalog moves to `#datasets`. Pass `home` to the map and your own pages too.
   */
  home?: boolean;
  /**
   * What Home and Datasets say until an administrator designs the home page: `{ title, tagline }`, each one string or
   * one per interface language (`{ en: "Start exploring.", de: "Entdecken Sie los." }`). Default: the catalog's own.
   */
  homeDefaults?: HomeDefaults;
  /** More sections for the Organization page, as tabs after the built-in ones (an install receipt, say). */
  organizationSections?: OrganizationSection[];
  /**
   * Offer joining by email domain on Organization > Access. Turn it off when the sign-in provider can't let new people
   * sign up. Default true.
   */
  domainJoin?: boolean;
  /** The basemaps the map viewer offers, for Organization > Site > Maps. Default DEFAULT_BASEMAPS. */
  basemaps?: BasemapOption[];
  /** Your notifications page, for the user menu. */
  notificationsHref?: string;
  /** Your own settings page, instead of the built-in one (profile, role, groups, Sign out). */
  settingsHref?: string;
  /** Where people change their name or password (your sign-in provider's account page), linked from Settings. */
  accountHref?: string;
  /**
   * Where a web map's "View" goes, e.g. `(id) => "./?webmap=" + encodeURIComponent(id)` for a
   * CatalogExplorerApp map viewer. Without it, the map opens view-only on the portal's own map page, as a dataset's
   * "View" does: its layers, styles and view, the tools to look at it, and (with `mapHref`) Open in Map for a dataset.
   */
  mapViewerHref?: (mapId: string) => string;
}

function viewFromHash(hash: string): View | null {
  const m = /^#(item|map|group)=(.+)$/.exec(hash);
  if (m) return { page: m[1] as "item" | "map" | "group", id: decodeURIComponent(m[2]!) };
  const q = /^#datasets(?:=(.*))?$/.exec(hash);
  if (q) return q[1] ? { page: "gallery", query: decodeURIComponent(q[1]) } : { page: "gallery" };
  const p = /^#(groups|content|organization|settings)$/.exec(hash);
  return p ? { page: p[1] as "groups" | "content" | "organization" | "settings" } : null;
}

/** The site's map page with one dataset switched on, at the view the visitor has now. */
function workspaceUrl(
  mapHref: string,
  datasetId: string,
  map: { getZoom: () => number; getCenter: () => { lat: number; lng: number } } | null,
  here: unknown,
): string {
  // `here` changes whenever the map moves, so the link is worked out again; the map itself says where it is.
  const center = map && here ? map.getCenter() : null;
  const hash = formatHash({ ...(center ? { zoom: map!.getZoom(), lat: center.lat, lng: center.lng } : {}), layers: [datasetId] });
  return mapHref.split("#")[0] + hash;
}

/** The page's address. With a Home page, the bare address is Home and the catalog is #datasets. */
function urlFor(view: View, home: boolean): string {
  if (view.page === "home" || (view.page === "gallery" && !home && !view.query)) return location.pathname + location.search;
  if (view.page === "gallery") return view.query ? `#datasets=${encodeURIComponent(view.query)}` : "#datasets";
  return "id" in view ? `#${view.page}=${encodeURIComponent(view.id)}` : `#${view.page}`;
}

type View =
  | { page: "home" }
  | { page: "gallery"; query?: string }
  | { page: "settings" }
  | { page: "groups" }
  | { page: "content" }
  | { page: "organization" }
  | { page: "item"; id: string }
  | { page: "map"; id: string }
  | { page: "group"; id: string };

function Portal({
  title,
  subtitle,
  logo,
  initialItem,
  syncUrl = true,
  links = [],
  addHref,
  updateHref,
  mapHref,
  mapTab,
  home = false,
  homeDefaults: givenHomeDefaults,
  organizationSections,
  domainJoin,
  basemaps,
  notificationsHref,
  settingsHref,
  accountHref,
  mapViewerHref,
}: Pick<
  CatalogPortalAppProps,
  | "title"
  | "subtitle"
  | "logo"
  | "initialItem"
  | "syncUrl"
  | "links"
  | "addHref"
  | "updateHref"
  | "mapHref"
  | "mapTab"
  | "home"
  | "homeDefaults"
  | "organizationSections"
  | "domainJoin"
  | "basemaps"
  | "notificationsHref"
  | "settingsHref"
  | "accountHref"
  | "mapViewerHref"
>) {
  const t = useT();
  // Defaults given per language are read in the language on screen; everything below sees plain text.
  const homeDefaults = useMemo<HomeContent | undefined>(() => {
    if (!givenHomeDefaults) return undefined;
    const { title, tagline, ...rest } = givenHomeDefaults;
    const lang = t.locale ?? "en";
    return { ...rest, ...(title === undefined ? {} : { title: textIn(title, lang) }), ...(tagline === undefined ? {} : { tagline: textIn(tagline, lang) }) };
  }, [givenHomeDefaults, t.locale]);
  const start: View = home ? { page: "home" } : { page: "gallery" };
  const { catalog, getCollection, status, map: liveMap, viewBBox } = usePortolan();
  const portal = useOptionalPortal();
  const [view, setView] = useState<View>(
    () => (syncUrl && typeof location !== "undefined" ? viewFromHash(location.hash) : null) ?? (initialItem ? { page: "item", id: initialItem } : start),
  );

  // A dataset's "View" is a map of that dataset alone, opened like a saved web map: view-only, with the site's tools.
  const viewed = view.page === "map" ? getCollection(view.id) : undefined;
  const datasetId = viewed && !isWebMap(viewed) ? viewed.id : null;
  const datasetTitle = datasetId ? viewed!.title : undefined;
  const siteTools = viewerConfig(catalog).tools;
  const datasetMap = useMemo<WebMap | undefined>(
    () =>
      datasetId ? { version: 1, title: datasetTitle || datasetId, layers: [{ collection: datasetId }], ...(siteTools ? { tools: siteTools } : {}) } : undefined,
    // The tool list is compared by what it says: the catalog hands out a new one each time it is read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datasetId, datasetTitle, siteTools?.join()],
  );

  useEffect(() => {
    if (!syncUrl) return;
    const onPop = () => setView(viewFromHash(location.hash) ?? (home ? { page: "home" } : { page: "gallery" }));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [syncUrl, home]);

  const go = (next: View) => {
    setView(next);
    if (syncUrl) {
      try {
        history.pushState(null, "", urlFor(next, home));
      } catch {
        // The browser refused (rate limit or sandbox); the page still changes.
      }
    }
    window.scrollTo?.(0, 0);
  };
  const here = typeof location === "undefined" ? "#" : location.pathname + location.search;
  const self = portal?.self;
  // Datasets says what Home says: the administrator's title and tagline, or the catalog's own.
  const homeText = useHomeText(homeDefaults);
  const showOrg = !!portal && (portal.can("members:view") || portal.can("portal:configure"));
  // Pages for people who can't use them are left out of the bar, and their URLs fall back to the start page.
  const allowed = (v: View) =>
    v.page === "content" || v.page === "settings"
      ? !!self
      : v.page === "organization"
        ? showOrg
        : v.page === "groups" || v.page === "group"
          ? !!portal
          : v.page === "home"
            ? home
            : true;
  const page: View = allowed(view) || (portal && self === undefined) ? view : start;
  // A members' page opened by someone who can't use it: sign in (signed out) or no access (signed in). Other pages the
  // site doesn't have (Home turned off, Groups without a portal) fall back to the start page.
  const membersPage = view.page === "content" || view.page === "settings" || view.page === "organization" || view.page === "groups" || view.page === "group";
  const refused: ErrorPageKind | null = !allowed(view) && portal && self !== undefined && membersPage ? (self ? "noAccess" : "signIn") : null;
  const section: PortalSection =
    page.page === "group" ? "groups" : page.page === "item" || page.page === "map" || page.page === "gallery" ? "datasets" : page.page;
  const nav = useSiteNav({
    portalHref: here,
    home,
    mapHref,
    mapTab,
    notificationsHref,
    settingsHref,
    current: section,
    // Item pages and their maps belong to Datasets, a group's page to Groups: the tab stays marked and leads back.
    inside: page.page === "item" || page.page === "map" || page.page === "group",
    onNavigate: (s) => go(s === "datasets" ? { page: "gallery" } : { page: s }),
    links,
  });
  const header = <SiteBar title={title} subtitle={subtitle} logo={logo} links={nav.links} menu={nav.menu} homeLink={nav.homeLink} signOut={nav.signOut} />;
  const errorPage = (kind: ErrorPageKind, subject?: ErrorPageSubject) => (
    <ErrorPage kind={kind} subject={subject} homeHref={urlFor(start, home)} onHome={() => go(start)} />
  );
  // A page that is only an error: the site bar, the error and the footer.
  const errorShell = (body: ReactElement) => (
    <div className="rgl-portal">
      {header}
      <main className="rgl-portal__main">{body}</main>
      <SiteFooter />
    </div>
  );
  const openItem = (c: { id: string }) => go({ page: "item", id: c.id });
  const openGroup = (g: { id: string }) => go({ page: "group", id: g.id });

  if (refused) return errorShell(errorPage(refused));
  // A map that is missing, or one the visitor can't open: the same page, so a link gives nothing away.
  if (page.page === "map" && !getCollection(page.id) && (status === "ready" || status === "error"))
    return errorShell(status === "error" ? errorPage("error") : errorPage("notFound", "map"));
  if (page.page === "home") {
    return (
      <div className="rgl-portal">
        {header}
        <main className="rgl-portal__main rgl-portal__main--home">
          <HomePage
            defaults={homeDefaults}
            onSearch={(q) => go({ page: "gallery", query: q || undefined })}
            datasetsHref={urlFor({ page: "gallery" }, home)}
            onBrowse={() => go({ page: "gallery" })}
            mapHref={mapHref}
            onOpenItem={openItem}
            itemHref={(c) => urlFor({ page: "item", id: c.id }, home)}
          />
        </main>
        <SiteFooter />
      </div>
    );
  }
  // A map page has the map viewer's bar: the site's name (a link Home), the same tabs as every other page (so the way
  // back to the catalog stays where it was), the layer or map's title centred, and the user.
  const mapTitle = (title: string | undefined) => (
    <div className="rgl-webmapbar">
      <p className="rgl-webmapbar__title">
        <span className="rgl-webmapbar__name" title={title}>
          {title}
        </span>
      </p>
    </div>
  );
  const mapHeader =
    page.page === "map" ? (
      <SiteBar
        title={title}
        subtitle={subtitle}
        logo={logo}
        links={mapTab === false ? [] : nav.links}
        menu={nav.menu}
        homeLink={nav.homeLink}
        signOut={nav.signOut}
        center={mapTitle(getCollection(page.id)?.title)}
        fluid
      />
    ) : null;
  if (page.page === "map") {
    // One view-only map for a saved web map and for a dataset on its own: the author's layers, styles and view (for a
    // dataset, the dataset at its extent), the tools to look at it, Share, and a way into the Map workspace.
    const webMap = isWebMap(getCollection(page.id));
    return (
      <WebMapSessionProvider id={webMap ? page.id : null} map={webMap ? undefined : datasetMap} viewOnly>
        <MapWorkbench
          header={mapHeader}
          syncUrl={false}
          shareLink
          hoverInfo
          // A dataset opens in the site's Map workspace as a layer, where the visitor is looking now.
          workspaceHref={datasetId && mapHref ? workspaceUrl(mapHref, datasetId, liveMap, viewBBox) : undefined}
        />
      </WebMapSessionProvider>
    );
  }
  return (
    <div className="rgl-portal">
      {header}
      <main className={page.page === "gallery" ? "rgl-portal__main rgl-portal__main--catalog" : "rgl-portal__main"}>
        {page.page === "gallery" ? (
          <DataCatalog
            key={page.query ?? ""}
            initialQuery={page.query}
            hero={{ title: homeText.title, text: homeText.tagline, headingLevel: 1, loading: homeText.loading }}
            fill
            onOpen={openItem}
            actions={
              // Only Add data here (the owner's call): a new map starts from the map viewer or an item's Open in map.
              portal?.can("content:create") && addHref ? (
                <ButtonLink variant="primary" href={safeHref(addHref)} icon={<Plus size={16} aria-hidden="true" />}>
                  {t("app.addData")}
                </ButtonLink>
              ) : undefined
            }
          />
        ) : page.page === "groups" ? (
          <>
            <GroupsBrowser title={t("app.groups")} onOpenGroup={openGroup} groupHref={(g) => urlFor({ page: "group", id: g.id }, home)} headingLevel={2} />
          </>
        ) : page.page === "group" ? (
          <GroupPage groupId={page.id} onOpenItem={openItem} notFound={errorPage("notFound", "group")} />
        ) : page.page === "settings" ? (
          <>
            <AccountSettings
              title={t("app.account")}
              accountHref={accountHref}
              onOpenGroup={openGroup}
              groupHref={(g) => urlFor({ page: "group", id: g.id }, home)}
            />
          </>
        ) : page.page === "content" ? (
          <>
            <MyContent
              onOpen={openItem}
              itemHref={(c) => urlFor({ page: "item", id: c.id }, home)}
              addHref={addHref}
              headingLevel={1}
              className="rgl-content--page"
            />
          </>
        ) : page.page === "organization" ? (
          <OrganizationPage sections={organizationSections} homeDefaults={homeDefaults} domainJoin={domainJoin} basemaps={basemaps} />
        ) : (
          <>
            {isWebMap(getCollection(page.id)) ? (
              <WebMapPage
                mapId={page.id}
                portal={!!portal}
                openHref={mapViewerHref?.(page.id)}
                onOpen={mapViewerHref ? undefined : () => go({ page: "map", id: page.id })}
                onOpenLayer={(id) => go({ page: "item", id })}
                onDeleted={() => go({ page: "gallery" })}
              />
            ) : getCollection(page.id) ? (
              portal ? (
                <DatasetPage
                  itemId={page.id}
                  onOpenInMap={() => go({ page: "map", id: page.id })}
                  updateHref={updateHref}
                  onDeleted={() => go({ page: "gallery" })}
                />
              ) : (
                <ItemDetails collectionId={page.id} headingLevel={1} onOpenInMap={() => go({ page: "map", id: page.id })} />
              )
            ) : status === "loading" ? (
              <ItemSkeleton />
            ) : status === "ready" ? (
              // Missing, or one the user can't open: the same answer, so a link gives nothing away.
              errorPage("notFound", "dataset")
            ) : status === "error" ? (
              errorPage("error")
            ) : null}
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

/**
 * A data portal: the catalog as a searchable marketplace (filters, cards, sort), an item page for each (overview, fields, data, files,
 * and URLs for desktop GIS), and a map page. The pattern for publishing a catalog to the public.
 */
export function CatalogPortalApp({
  title,
  subtitle,
  logo,
  initialItem,
  syncUrl,
  links,
  portal,
  addHref,
  updateHref,
  mapHref,
  mapTab,
  home,
  homeDefaults,
  organizationSections,
  domainJoin,
  basemaps,
  notificationsHref,
  settingsHref,
  accountHref,
  mapViewerHref,
  ...data
}: CatalogPortalAppProps) {
  const page = (
    <Portal
      {...{
        title,
        subtitle,
        logo,
        initialItem,
        syncUrl,
        links,
        addHref,
        updateHref,
        mapHref,
        mapTab,
        home,
        homeDefaults,
        organizationSections,
        domainJoin,
        basemaps,
        notificationsHref,
        settingsHref,
        accountHref,
        mapViewerHref,
      }}
    />
  );
  return (
    <AppProviders {...data} publicBasemaps={basemaps} awaitSiteSettings={!!portal}>
      {portal ? (
        <PortalProvider adapter={portal}>
          <SiteBasemaps />
          {page}
        </PortalProvider>
      ) : (
        <>
          <SiteBasemaps />
          {page}
        </>
      )}
    </AppProviders>
  );
}

/** Reads the catalog again a few times while the CDN catches up with a change. */
function useCatalogCatchUp() {
  const { refreshCatalog } = usePortolan();
  return () =>
    void (async () => {
      for (const wait of [0, 2000, 5000, 15000]) {
        await new Promise((r) => setTimeout(r, wait));
        if (await refreshCatalog().catch(() => false)) return;
      }
    })();
}

/**
 * A dataset's page in a portal: Edit and Share for people who may, a More menu with Upload new version and Delete, and
 * Restore on its History tab.
 */
function DatasetPage({
  itemId,
  onOpenInMap,
  updateHref,
  onDeleted,
}: {
  itemId: string;
  onOpenInMap: () => void;
  updateHref?: (id: string) => string;
  onDeleted: () => void;
}) {
  const t = useT();
  const { self, adapter, can } = usePortal();
  const { getCollection, refreshCatalog } = usePortolan();
  const catchUp = useCatalogCatchUp();
  const sharing = usePortalQuery((a) => (self ? a.getSharing(itemId) : Promise.resolve(null)), [itemId, self?.id]);
  const [ownerRevision, setOwnerRevision] = useState(0);
  const owner = usePortalQuery((a) => (a.getItemOwner ? a.getItemOwner(itemId) : Promise.resolve(null)), [itemId, self?.id, ownerRevision]);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [owning, setOwning] = useState(false);
  const collection = getCollection(itemId);
  const editable = can("content:edit-any") || canEditItem(self, sharing.data);
  // Everything an owner or administrator does to the dataset, past View and Share, lives in one More menu.
  const more: MenuItem[] = editable
    ? [
        ...(adapter.updateItemDetails && collection ? [{ label: t("app.editDetails"), onSelect: () => setEditing(true) }] : []),
        ...(adapter.setItemOwner && can("content:edit-any") ? [{ label: t("app.changeOwner"), onSelect: () => setOwning(true) }] : []),
        ...(updateHref && can("content:create") ? [{ label: t("app.uploadNewVersion"), href: updateHref(itemId) }] : []),
        ...(adapter.deleteItem ? [{ label: t("ui.delete"), onSelect: () => setDeleting(true) }] : []),
      ]
    : [];
  return (
    <>
      <ItemDetails
        collectionId={itemId}
        headingLevel={1}
        onOpenInMap={onOpenInMap}
        owner={owner.data ? (owner.data.name ?? undefined) : undefined}
        onRestoreVersion={
          editable && adapter.restoreItemVersion
            ? async (version) => {
                await adapter.restoreItemVersion!(itemId, version);
                catchUp();
              }
            : undefined
        }
        actions={
          <>
            <ShareAction itemId={itemId} title={collection?.title} />
            {collection ? <FileLinksAction collection={collection} /> : null}
            {more.length ? (
              <Dropdown
                label={t("app.moreActions")}
                triggerVariant="secondary"
                triggerClassName="rgl-item__more"
                trigger={<MoreHorizontal size={18} aria-hidden="true" />}
                items={more}
              />
            ) : null}
          </>
        }
      />
      {collection && adapter.updateItemDetails ? (
        <ItemDetailsEditor
          open={editing}
          onClose={() => setEditing(false)}
          kind="dataset"
          value={itemDetailsOf(collection.raw)}
          thumbnail={collection.thumbnail}
          onThumbnail={adapter.updateItemThumbnail ? (image) => adapter.updateItemThumbnail!(itemId, image) : undefined}
          onSave={async (details) => {
            await adapter.updateItemDetails!(itemId, details);
            catchUp();
          }}
        />
      ) : null}
      <ChangeOwnerDialog
        open={owning}
        onClose={() => setOwning(false)}
        itemId={itemId}
        itemTitle={collection?.title}
        ownerId={owner.data?.id ?? sharing.data?.owner}
        onSaved={() => setOwnerRevision((n) => n + 1)}
      />
      {deleting && adapter.deleteItem ? (
        <ConfirmDialog
          open
          onClose={() => setDeleting(false)}
          kind="danger"
          heading={t("app.deleteThisDataset")}
          confirmLabel={t("app.deleteDataset")}
          onConfirm={async () => {
            await adapter.deleteItem!(itemId);
            await refreshCatalog().catch(() => false);
            onDeleted();
          }}
        >
          <p>&ldquo;{collection?.title ?? itemId}&rdquo; and its files leave the catalog for everyone. Maps that use it lose the layer.</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}

/** A web map's item page, with the same Share and More actions menu as a dataset's. */
function WebMapPage({
  mapId,
  portal,
  ...rest
}: {
  mapId: string;
  portal: boolean;
  openHref?: string;
  onOpen?: () => void;
  onOpenLayer: (id: string) => void;
  onDeleted: () => void;
}) {
  const { getCollection } = usePortolan();
  const title = getCollection(mapId)?.title;
  return portal ? <PortalWebMapPage mapId={mapId} title={title} {...rest} /> : <PlainWebMapPage mapId={mapId} {...rest} />;
}

/** A web map's page without a portal: Edit details (saved maps) and Delete in the More actions menu. */
function PlainWebMapPage({
  mapId,
  ...rest
}: {
  mapId: string;
  openHref?: string;
  onOpen?: () => void;
  onOpenLayer: (id: string) => void;
  onDeleted: () => void;
}) {
  const edit = useEditMap(mapId);
  return (
    <>
      <WebMapItem mapId={mapId} headingLevel={1} {...rest} more={edit.item ? [edit.item] : []} />
      {edit.dialog}
    </>
  );
}

function PortalWebMapPage({
  mapId,
  title,
  ...rest
}: {
  mapId: string;
  title?: string;
  openHref?: string;
  onOpen?: () => void;
  onOpenLayer: (id: string) => void;
  onDeleted: () => void;
}) {
  const t = useT();
  const { self, adapter, can } = usePortal();
  const [ownerRevision, setOwnerRevision] = useState(0);
  const owner = usePortalQuery((a) => (a.getItemOwner ? a.getItemOwner(mapId) : Promise.resolve(null)), [mapId, self?.id, ownerRevision]);
  const sharing = usePortalQuery((a) => (self ? a.getSharing(mapId) : Promise.resolve(null)), [mapId, self?.id, ownerRevision]);
  const [owning, setOwning] = useState(false);
  const [editingCatalogMap, setEditingCatalogMap] = useState(false);
  const [deletingCatalogMap, setDeletingCatalogMap] = useState(false);
  const { getCollection, refreshCatalog } = usePortolan();
  const catchUp = useCatalogCatchUp();
  const edit = useEditMap(mapId);
  // A map published in the catalog (not saved from the map viewer) is edited and deleted through the portal, like a
  // dataset: the deploy writes the catalog.
  const record = webMapOf(getCollection(mapId));
  const editable = can("content:edit-any") || canEditItem(self, sharing.data);
  const catalogMap = record?.source === "catalog" && editable ? record : null;
  const more: MenuItem[] = [
    ...(edit.item ? [edit.item] : []),
    ...(catalogMap && adapter.updateItemDetails ? [{ label: t("app.editDetails"), onSelect: () => setEditingCatalogMap(true) }] : []),
    ...(adapter.setItemOwner && can("content:edit-any") ? [{ label: t("app.changeOwner"), onSelect: () => setOwning(true) }] : []),
    ...(catalogMap && adapter.deleteItem ? [{ label: t("ui.delete"), onSelect: () => setDeletingCatalogMap(true) }] : []),
  ];
  return (
    <>
      <WebMapItem
        mapId={mapId}
        headingLevel={1}
        {...rest}
        owner={owner.data?.name ?? undefined}
        more={more}
        actions={<ShareAction itemId={mapId} title={title} />}
      />
      {edit.dialog}
      {catalogMap && adapter.updateItemDetails ? (
        <ItemDetailsEditor
          open={editingCatalogMap}
          onClose={() => setEditingCatalogMap(false)}
          kind="map"
          fields={["title", "summary", "description", "keywords"]}
          value={{ title: catalogMap.map.title, summary: catalogMap.map.summary, description: catalogMap.map.description, keywords: catalogMap.map.tags ?? [] }}
          onSave={async (details) => {
            await adapter.updateItemDetails!(mapId, details);
            catchUp();
          }}
        />
      ) : null}
      {catalogMap && deletingCatalogMap && adapter.deleteItem ? (
        <ConfirmDialog
          open
          onClose={() => setDeletingCatalogMap(false)}
          kind="danger"
          heading={t("app.deleteThisMap")}
          confirmLabel={t("app.deleteMap")}
          onConfirm={async () => {
            await adapter.deleteItem!(mapId);
            await refreshCatalog().catch(() => false);
            rest.onDeleted();
          }}
        >
          <p>&ldquo;{catalogMap.map.title}&rdquo; is deleted for everyone. Its layers stay in the catalog.</p>
        </ConfirmDialog>
      ) : null}
      <ChangeOwnerDialog
        open={owning}
        onClose={() => setOwning(false)}
        itemId={mapId}
        itemTitle={title}
        ownerId={owner.data?.id ?? sharing.data?.owner}
        onSaved={() => setOwnerRevision((n) => n + 1)}
      />
    </>
  );
}

/** "Edit details" for a saved web map, for people who may save over it: title, summary, description and tags. */
function useEditMap(mapId: string): { item?: MenuItem; dialog: ReactNode } {
  const { getCollection, webMaps, reloadWebMaps } = usePortolan();
  const t = useT();
  const [open, setOpen] = useState(false);
  const record = webMapOf(getCollection(mapId));
  if (!webMaps || !record || record.source !== "saved" || !record.canEdit) return { dialog: null };
  const { map } = record;
  return {
    item: { label: t("app.editDetails"), onSelect: () => setOpen(true) },
    dialog: (
      <ItemDetailsEditor
        open={open}
        onClose={() => setOpen(false)}
        kind="map"
        fields={["title", "summary", "description", "keywords"]}
        value={{ title: map.title, summary: map.summary, description: map.description, keywords: map.tags ?? [] }}
        onSave={async (d) => {
          const next = { ...map };
          if (d.title) next.title = d.title;
          if (d.summary !== undefined) next.summary = d.summary ?? undefined;
          if (d.description !== undefined) next.description = d.description ?? undefined;
          if (d.keywords !== undefined) next.tags = d.keywords;
          await webMaps.update(record.id, next, record.revision);
          await reloadWebMaps();
        }}
      />
    ),
  };
}

/** Share on an item page, only for someone who may change the item's sharing. */
function ShareAction({ itemId, title }: { itemId: string; title?: string }) {
  const t = useT();
  const { self } = usePortal();
  const sharing = usePortalQuery((a) => (self ? a.getSharing(itemId) : Promise.resolve(null)), [itemId, self?.id]);
  const [open, setOpen] = useState(false);
  if (!canEditItem(self, sharing.data)) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)} icon={<Share2 size={16} aria-hidden="true" />}>
        {t("app.share")}
      </Button>
      <ShareDialog open={open} onClose={() => setOpen(false)} itemId={itemId} itemTitle={title} />
    </>
  );
}
