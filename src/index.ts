// Components
export { PortolanProvider, MapScope, usePortolan, useCollection, useItems, useMap } from "./context/PortolanContext";
export type { PortolanContextValue, PortolanProviderProps, CatalogRefreshOptions, TimeSummary } from "./context/PortolanContext";
export { Map, DEFAULT_BASEMAP, BLANK_STYLE } from "./components/Map";
export { PointForecast, type PointForecastProps } from "./components/PointForecast";
export { CompareMaps, type CompareMapsProps, type CompareMode, type CompareSide, type CompareSideOptions } from "./components/CompareMaps";
export type { MapProps } from "./components/Map";
export { CatalogLayers, CollectionLayer, StaticCollectionLayer, PMTilesLayer, COGLayer, GeoParquetLayer } from "./components/layers";
export type { CatalogLayersProps, CollectionLayerProps, PMTilesLayerProps, COGLayerProps, GeoParquetLayerProps } from "./components/layers";
export { CatalogBrowser, collectionKind } from "./components/CatalogBrowser";
export type { CatalogBrowserProps } from "./components/CatalogBrowser";
export { CollectionGallery } from "./components/CollectionGallery";
export type { CollectionGalleryProps } from "./components/CollectionGallery";
export { Legend } from "./components/Legend";
export type { LegendProps } from "./components/Legend";
export { TimeSlider, CatalogTimeSlider, TimeTicks } from "./components/TimeSlider";
export type { TimeSliderProps, CatalogTimeSliderProps } from "./components/TimeSlider";
export { TimeSeriesLayer } from "./components/TimeSeriesLayer";
export type { TimeSeriesLayerProps } from "./components/TimeSeriesLayer";
export { AnimatedRasterLayer } from "./components/AnimatedRasterLayer";
export type { AnimatedRasterLayerProps } from "./components/AnimatedRasterLayer";
export { AnimatedRasterGL, zoomFade } from "./components/animatedRaster";
export { WindLayer } from "./components/WindLayer";
export type { WindLayerProps } from "./components/WindLayer";
export { WindParticlesGL } from "./components/windParticles";
export { autoThumbnail, peekThumbnail } from "./catalog/thumbnails";
export type { ThumbnailOptions } from "./catalog/thumbnails";
export { clearThumbnailCache, configureThumbnailCache } from "./catalog/thumbnailStore";
export type { ThumbnailCacheOptions } from "./catalog/thumbnailStore";
export { FeatureInfo } from "./components/FeatureInfo";
export type { FeatureInfoProps } from "./components/FeatureInfo";
export { DownloadPanel } from "./components/DownloadPanel";
export type { DownloadPanelProps } from "./components/DownloadPanel";
export { PeriodTimeSlider } from "./components/PeriodTimeSlider";
export type { PeriodTimeSliderProps } from "./components/PeriodTimeSlider";
export { FeatureTimeline } from "./components/FeatureTimeline";
export type { FeatureTimelineProps } from "./components/FeatureTimeline";
export { HoverInfo } from "./components/HoverInfo";
export type { HoverInfoProps } from "./components/HoverInfo";
export { MapLoading } from "./components/MapLoading";
export type { MapLoadingProps } from "./components/MapLoading";
export { PlaceSearch, goToPlace } from "./places/PlaceSearch";
export type { PlaceSearchProps } from "./places/PlaceSearch";
export { CatalogUpdateNotice } from "./components/CatalogUpdateNotice";
export type { CatalogUpdateNoticeProps } from "./components/CatalogUpdateNotice";
export { applyJoin, useJoinTable, setJoinedState, setJoinedStep } from "./components/useTableJoin";

// Layout
export { Shell, HeaderBar } from "./layout/Shell";
export type { ShellProps, HeaderBarProps } from "./layout/Shell";
export { Panel } from "./layout/Panel";
export type { PanelProps } from "./layout/Panel";
export { MORE_ID, ActionBar, ActionPanels, ActionPanelsPlaceholder } from "./layout/ActionBar";
export type { ActionBarProps, ActionPanelsProps, ActionItem } from "./layout/ActionBar";
export { Tabs } from "./layout/Tabs";
export type { TabsProps, TabItem } from "./layout/Tabs";
export { MapOverlay } from "./layout/MapOverlay";
export type { MapOverlayProps, OverlayPosition } from "./layout/MapOverlay";
export { Notice, Loader } from "./layout/feedback";
export type { NoticeProps, LoaderProps } from "./layout/feedback";

// Map tools
export { LayerList } from "./tools/LayerList";
export type { LayerListProps } from "./tools/LayerList";
export { SymbologyPanel } from "./tools/SymbologyPanel";
export type { SymbologyPanelProps } from "./tools/SymbologyPanel";
export { BasemapGallery, DEFAULT_BASEMAPS } from "./tools/BasemapGallery";
export type { BasemapGalleryProps, BasemapOption } from "./tools/BasemapGallery";
export { Bookmarks } from "./tools/Bookmarks";
export type { BookmarksProps, Bookmark } from "./tools/Bookmarks";
export { Coordinates } from "./tools/Coordinates";
export type { CoordinatesProps } from "./tools/Coordinates";
export { Measure } from "./tools/Measure";
export type { MeasureProps } from "./tools/Measure";
export { ExportImage } from "./tools/ExportImage";
export type { ExportImageProps } from "./tools/ExportImage";
export { ShareButton, UrlStateSync, parseHash, formatHash } from "./tools/ShareLink";
export type { ShareButtonProps } from "./tools/ShareLink";

// Data
export { CollectionInfo } from "./data/CollectionInfo";
export type { CollectionInfoProps } from "./data/CollectionInfo";
export { AttributeTable } from "./data/AttributeTable";
export type { AttributeTableProps } from "./data/AttributeTable";
export { FeatureFilter } from "./data/FeatureFilter";
export type { FeatureFilterProps } from "./data/FeatureFilter";
export { FeatureSearch } from "./data/FeatureSearch";
export type { FeatureSearchProps } from "./data/FeatureSearch";
export { Chart } from "./data/Chart";
export type { ChartProps, ChartAggregate } from "./data/Chart";
export { SummaryStats } from "./data/SummaryStats";
export type { SummaryStatsProps, Statistic } from "./data/SummaryStats";
export { FieldsTable } from "./data/FieldsTable";
export type { FieldsTableProps } from "./data/FieldsTable";
export { ItemDetails, ItemSkeleton } from "./data/ItemDetails";
export type { ItemDetailsProps } from "./data/ItemDetails";
export { DataUrls } from "./data/DataUrls";
export type { DataUrlsProps } from "./data/DataUrls";
export { useFeatureRows, guessLabelColumn, numericValues, zoomToRow } from "./data/useFeatureRows";
export type { FeatureRow, FeatureRowsState, UseFeatureRowsOptions } from "./data/useFeatureRows";

// UI building blocks (no catalog needed)
export { Thumbnail } from "./ui/Thumbnail";
export type { ThumbnailProps } from "./ui/Thumbnail";
export { ErrorBoundary } from "./ui/ErrorBoundary";
export type { ErrorBoundaryProps } from "./ui/ErrorBoundary";
export { CollectionThumbnail } from "./ui/CollectionThumbnail";
export type { CollectionThumbnailProps } from "./ui/CollectionThumbnail";
export { SearchBox } from "./ui/SearchBox";
export type { SearchBoxProps } from "./ui/SearchBox";
export { Pagination, usePaged } from "./ui/Pagination";
export type { PaginationProps, Paged } from "./ui/Pagination";
export { Expandable } from "./ui/Expandable";
export type { ExpandableProps } from "./ui/Expandable";
export { useCopy } from "./ui/useCopy";
export { CopyField } from "./ui/CopyField";
export type { CopyFieldProps } from "./ui/CopyField";
export { Switch } from "./ui/Switch";
export type { SwitchProps } from "./ui/Switch";
export { Dropdown } from "./ui/Dropdown";
export type { DropdownProps, MenuItem } from "./ui/Dropdown";
export { Accordion, AccordionItem } from "./ui/Accordion";
export type { AccordionItemProps } from "./ui/Accordion";
export { Flow } from "./ui/Flow";
export type { FlowProps } from "./ui/Flow";
export { SegmentedControl } from "./ui/SegmentedControl";
export type { SegmentedControlProps } from "./ui/SegmentedControl";
export { Dialog } from "./ui/Dialog";
export type { DialogProps } from "./ui/Dialog";
export { Tooltip } from "./ui/Tooltip";
export type { TooltipProps } from "./ui/Tooltip";
export { Combobox } from "./ui/Combobox";
export type { ComboboxProps, ComboboxOption } from "./ui/Combobox";
export { Spinner } from "./ui/Spinner";
export type { SpinnerProps } from "./ui/Spinner";
export { ProgressBar } from "./ui/ProgressBar";
export type { ProgressBarProps } from "./ui/ProgressBar";
export { Avatar, AvatarGroup, avatarColor, initialsOf } from "./ui/Avatar";
export type { AvatarProps, AvatarGroupProps } from "./ui/Avatar";
export { ToastProvider, Toast, useToast } from "./ui/Toast";
export type { ToastProviderProps, ToastProps, ToastOptions, ToastApi, ToastKind } from "./ui/Toast";
export { ConfirmDialog } from "./ui/ConfirmDialog";
export type { ConfirmDialogProps } from "./ui/ConfirmDialog";
export { TextField, InputMessage } from "./ui/TextField";
export type { TextFieldProps, InputMessageProps, FieldStatus } from "./ui/TextField";
export { ActionButton } from "./ui/ActionButton";
export { FormActions } from "./ui/FormActions";
export { FormSections } from "./ui/FormSections";
export type { FormSectionsProps, FormSection } from "./ui/FormSections";
export type { FormActionsProps } from "./ui/FormActions";
export type { ActionButtonProps, ActionStatus } from "./ui/ActionButton";
export { Button } from "./ui/Button";
export type { ButtonProps, ButtonVariant } from "./ui/Button";
export { Card } from "./ui/Card";
export type { CardProps } from "./ui/Card";
export { Chip } from "./ui/Chip";
export type { ChipProps } from "./ui/Chip";
export { Skeleton, EmptyState } from "./ui/Skeleton";
export type { SkeletonProps, EmptyStateProps } from "./ui/Skeleton";

// Data discovery: a catalog as a marketplace
export { DataCatalog } from "./discovery/DataCatalog";
export type { DataCatalogProps } from "./discovery/DataCatalog";
export { DatasetCard, CollectionCard } from "./discovery/DatasetCard";
export type { DatasetCardProps, CollectionCardProps } from "./discovery/DatasetCard";
export { FacetGroup } from "./discovery/FacetGroup";
export type { FacetGroupProps } from "./discovery/FacetGroup";
export { CatalogHero } from "./discovery/CatalogHero";
export type { CatalogHeroProps } from "./discovery/CatalogHero";
export { catalogStats, HeroBackdrop, HeroSearch, HeroStats, HeroTopics } from "./discovery/HeroParts";
export type { HeroSearchProps, HeroStat, HeroTopicsProps } from "./discovery/HeroParts";
export { PageHeader } from "./layout/PageHeader";
export type { PageHeaderProps } from "./layout/PageHeader";

// Sign-in and access (works with any auth provider through an AuthAdapter)
export { AuthProvider, useAuth, useAuthFetch, useDemoAuth, hasRole, canAccess, collectionAccess } from "./auth/AuthContext";
export type { AuthAdapter, AuthUser, AuthProviderProps, AuthFetchOptions, CollectionAccess } from "./auth/AuthContext";
export { SignedIn, SignedOut, Can, UserMenu, AccessBadge, displayName } from "./auth/components";
export type { CanProps, UserMenuProps, AccessBadgeProps } from "./auth/components";

// Templates: whole apps from a catalog URL
export type { AppBaseProps, SiteLink, SiteHome } from "./templates/AppFrame";
export { AppProviders, SiteBar } from "./templates/AppFrame";
export { SitePage, useSiteNav, portalHash } from "./templates/site";
export type { SitePageProps, SiteNavOptions, SiteNav, SiteSection, PortalSection } from "./templates/site";
export { CatalogExplorerApp } from "./templates/CatalogExplorerApp";
export type { CatalogExplorerAppProps } from "./templates/CatalogExplorerApp";
export { DataViewerApp } from "./templates/DataViewerApp";
export type { DataViewerAppProps } from "./templates/DataViewerApp";
export { TimeViewerApp } from "./templates/TimeViewerApp";
export type { TimeViewerAppProps } from "./templates/TimeViewerApp";
export { CatalogPortalApp } from "./templates/CatalogPortalApp";
export type { CatalogPortalAppProps } from "./templates/CatalogPortalApp";
export { DashboardApp } from "./templates/DashboardApp";
export type { DashboardAppProps } from "./templates/DashboardApp";
export { StoryMapApp, activeChapterIndex } from "./templates/StoryMapApp";
export { EmbedMapApp } from "./templates/EmbedMapApp";
export type { EmbedMapAppProps } from "./templates/EmbedMapApp";
export { EmbedButton } from "./tools/EmbedButton";
export type { EmbedButtonProps } from "./tools/EmbedButton";
export { embedUrl, embedSnippet, parseEmbedHash } from "./tools/embed";
export type { EmbedState, EmbedSnippetOptions } from "./tools/embed";
export type { StoryMapAppProps, StoryChapter } from "./templates/StoryMapApp";

// Headless core (also available alone from "@earthal-labs/regolith-ui/core"), plus the readers that load on first use
export * from "./core";
export { readGeoParquet, readGeoParquetCached } from "./catalog/geoparquet";
export type { ReadGeoParquetOptions } from "./catalog/geoparquet";
export { registerProtocols, getPMTiles, colorCog } from "./protocols";
export { readTable, loadJoinTable, joinFromCollection, autoJoinColor, groupByTime, joinColumns, joinColorExpression } from "./catalog/table";
export type { TableJoin, CatalogJoinSpec, JoinColor, JoinedTable, TableRow } from "./catalog/table";

// Portal: roles, members, groups and sharing (backend through a PortalAdapter)
export { PortalProvider, usePortal, useOptionalPortal, usePortalQuery } from "./portal/PortalContext";
export type { PortalContextValue, PortalProviderProps, PortalQuery } from "./portal/PortalContext";
export { ShareDialog } from "./portal/ShareDialog";
export type { ShareDialogProps } from "./portal/ShareDialog";
export { GroupCard, GroupsBrowser, GroupFormDialog, GroupMembers } from "./portal/groups";
export type { GroupCardProps, GroupsBrowserProps, GroupFormDialogProps, GroupMembersProps } from "./portal/groups";
export { MembersTable, InviteDialog, InviteMembersDialog, RoleSelect } from "./portal/members";
export type { MembersTableProps, InviteDialogProps, RoleSelectProps } from "./portal/members";
export { BulkInviteDialog, sendInvitations } from "./portal/bulkInvite";
export type { BulkInviteDialogProps } from "./portal/bulkInvite";
export { OrganizationPage } from "./portal/organization";
export { SiteBanner, bannerShowing, bannerKey } from "./portal/SiteBanner";
export type { SiteBannerProps } from "./portal/SiteBanner";
export { Banner } from "./ui/Banner";
export type { BannerProps } from "./ui/Banner";
export type { OrganizationPageProps, OrganizationSection } from "./portal/organization";
export { BUILT_IN_ROLES, privilegesOf, can, canEditItem, canManageGroup, rolesWithin, shareLevels, widerAccess, accessLabel } from "./portal/privileges";
export { createMemoryPortal, seedPortalState } from "./portal/memory";
export type { MemoryPortal, MemoryPortalSeed } from "./portal/memory";
export {
  createPortalEngine,
  emptyPortalState,
  claimMembership,
  MAX_BULK_INVITES,
  MAX_ACTIVITY,
  KNOWN_PRIVILEGES,
  bannerFields,
  BANNER_MAX,
} from "./portal/engine";
export type { PortalEngine, PortalEngineOptions, PortalState, NewItem, SignInClaims, ClaimResult } from "./portal/engine";
export { createHttpPortal } from "./portal/http";
export type { HttpPortalOptions, PortalFeature } from "./portal/http";
export { PortalError } from "./portal/types";
export type * from "./portal/types";
export { brandColorVars, brandImageOk, brandColorOk, contrastRatio, readableAccent, siteBrandFields, BRAND_DATA_URL_MAX } from "./portal/brandCore";
export { applyItemDetails, itemDetailsFields, itemDetailsOf, parseTags, SUMMARY_MAX } from "./portal/itemDetails";

// Multistep forms
export { Stepper } from "./ui/Stepper";
export type { StepperProps, StepperStep } from "./ui/Stepper";
export { FileDrop, acceptsFile } from "./ui/FileDrop";
export type { FileDropProps } from "./ui/FileDrop";
export { FeaturedContent, FeaturedEditor, FeaturedPicks } from "./portal/featured";
export type { FeaturedContentProps, FeaturedEditorProps, FeaturedPicksProps } from "./portal/featured";
export { HomePage, HomeFields, HomeStats, homeImageOk, useHomeText } from "./portal/home";
export type { HomePageProps, HomeFieldsProps } from "./portal/home";
export { HomePreview } from "./portal/homePreview";
export type { HomePreviewProps } from "./portal/homePreview";
export { SiteEditor, SiteSettings, BrandImageField, AccentPicker, BRAND_SWATCHES } from "./portal/site";
export type { SiteEditorProps, SiteSettingsProps, BrandImageFieldProps, AccentPickerProps } from "./portal/site";
export { useSiteBrand, useApplySiteBrand, previewSiteBrand } from "./portal/brand";
export { ItemDetailsEditor } from "./portal/itemEditor";
export type { ItemDetailsEditorProps } from "./portal/itemEditor";
export { ChangeOwnerDialog } from "./portal/ChangeOwnerDialog";
export type { ChangeOwnerDialogProps } from "./portal/ChangeOwnerDialog";
export { Markdown, markdownText } from "./ui/Markdown";
export type { MarkdownProps } from "./ui/Markdown";
export { MarkdownEditor } from "./ui/MarkdownEditor";
export type { MarkdownEditorProps } from "./ui/MarkdownEditor";
export { AccountSettings } from "./portal/settings";
export type { AccountSettingsProps } from "./portal/settings";
export { MyContent, BulkShareDialog, sharingSummary } from "./portal/content";
export type { MyContentProps, BulkShareDialogProps } from "./portal/content";
export { GroupPage } from "./portal/GroupPage";
export type { GroupPageProps } from "./portal/GroupPage";

// Web maps: saved arrangements of catalog layers
export {
  parseWebMap,
  checkWebMap,
  newWebMap,
  catalogWebMaps,
  webMapFromViewer,
  isWebMap,
  webMapOf,
  webMapCollection,
  CATALOG_MAP_ID,
  WEBMAP_FIELD,
  MAX_WEBMAP_BYTES,
} from "./catalog/webmap";
export type { WebMap, WebMapLayer, WebMapView, WebMapRecord } from "./catalog/webmap";
export { createHttpWebMaps, createMemoryWebMaps } from "./webmap/adapter";
export type { WebMapAdapter, HttpWebMapsOptions, MemoryWebMapsOptions } from "./webmap/adapter";
export { WebMapSessionProvider, useWebMapSession } from "./webmap/session";
export type { WebMapSession, WebMapSessionProviderProps, WebMapMeta } from "./webmap/session";
export { SaveMapDialog, WebMapControls, WebMapSavePanel, WebMapTitle } from "./webmap/SaveMap";
export type { SaveMapDialogProps } from "./webmap/SaveMap";
export { WebMapItem } from "./webmap/WebMapItem";
export { AddDataDialog, MapLayersPanel } from "./webmap/AddData";
export type { AddDataDialogProps } from "./webmap/AddData";
export { isExternal, EXTERNAL_FIELD } from "./context/PortolanContext";
export type { WebMapItemProps } from "./webmap/WebMapItem";
export { webMapPageUrl } from "./templates/CatalogExplorerApp";
