// @earthal-labs/regolith-ui: every component, hook and helper, grouped the way the gallery is.
// The headless helpers are also available alone, without React, from "@earthal-labs/regolith-ui/core".

// ---------------------------------------------------------------------------------------------------------------------
// Components: the base pieces every other part is built from. None of them needs a catalog.
// ---------------------------------------------------------------------------------------------------------------------

// Buttons
export { Button, ButtonLink, IconButton, buttonClassName } from "./ui/Button";
export type { ButtonProps, ButtonLinkProps, IconButtonProps, ButtonLook, ButtonVariant, ButtonSize } from "./ui/Button";
export { VisuallyHidden } from "./ui/VisuallyHidden";
export type { VisuallyHiddenProps } from "./ui/VisuallyHidden";
export { PlayButton } from "./ui/PlayButton";
export type { PlayButtonProps } from "./ui/PlayButton";
export { ActionButton } from "./ui/ActionButton";
export type { ActionButtonProps, ActionStatus } from "./ui/ActionButton";
export { CopyButton } from "./ui/CopyButton";
export type { CopyButtonProps } from "./ui/CopyButton";
export { useCopy } from "./ui/useCopy";

// Inputs
export { Field, TextField, InputMessage } from "./ui/TextField";
export type { FieldProps, FieldControlProps, FieldSize, TextFieldProps, InputMessageProps, FieldStatus } from "./ui/TextField";
export { NumberField } from "./ui/NumberField";
export type { NumberFieldProps } from "./ui/NumberField";
export { Select } from "./ui/Select";
export type { SelectProps, SelectOption } from "./ui/Select";
export { ColorInput } from "./ui/ColorInput";
export type { ColorInputProps } from "./ui/ColorInput";
export { Checkbox, CheckboxGroup, RadioGroup } from "./ui/Choice";
export type { CheckboxGroupProps, CheckboxProps, RadioGroupProps, RadioOption } from "./ui/Choice";
export { Slider } from "./ui/Slider";
export type { SliderProps } from "./ui/Slider";
export { SwatchPicker } from "./ui/SwatchPicker";
export type { SwatchPickerProps, Swatch } from "./ui/SwatchPicker";
export { SearchBox } from "./ui/SearchBox";
export type { SearchBoxProps } from "./ui/SearchBox";
export { Combobox } from "./ui/Combobox";
export type { ComboboxProps, ComboboxOption } from "./ui/Combobox";
export { Switch } from "./ui/Switch";
export type { SwitchProps } from "./ui/Switch";
export { SegmentedControl } from "./ui/SegmentedControl";
export type { SegmentedControlProps } from "./ui/SegmentedControl";
export { CopyField } from "./ui/CopyField";
export type { CopyFieldProps } from "./ui/CopyField";
export { FileDrop, FilePicker, acceptsFile } from "./ui/FileDrop";
export type { FileDropProps, FilePickerProps } from "./ui/FileDrop";
export { MarkdownEditor } from "./ui/MarkdownEditor";
export type { MarkdownEditorProps } from "./ui/MarkdownEditor";
export { FormSections } from "./ui/FormSections";
export type { FormSectionsProps, FormSection } from "./ui/FormSections";
export { FormActions } from "./ui/FormActions";
export type { FormActionsProps } from "./ui/FormActions";

// Feedback
export { Notice, Loader } from "./layout/feedback";
export type { NoticeProps, LoaderProps } from "./layout/feedback";
export { Banner } from "./ui/Banner";
export type { BannerProps } from "./ui/Banner";
export { ToastProvider, Toast, useToast } from "./ui/Toast";
export type { ToastProviderProps, ToastProps, ToastOptions, ToastApi, ToastKind } from "./ui/Toast";
export { ProgressBar } from "./ui/ProgressBar";
export type { ProgressBarProps } from "./ui/ProgressBar";
export { Spinner } from "./ui/Spinner";
export type { SpinnerProps } from "./ui/Spinner";
export { Skeleton, EmptyState } from "./ui/Skeleton";
export type { SkeletonProps, EmptyStateProps } from "./ui/Skeleton";
export { ErrorBoundary } from "./ui/ErrorBoundary";
export type { ErrorBoundaryProps } from "./ui/ErrorBoundary";

// Overlays
export { Dialog } from "./ui/Dialog";
export type { DialogProps } from "./ui/Dialog";
export { ConfirmDialog } from "./ui/ConfirmDialog";
export type { ConfirmDialogProps } from "./ui/ConfirmDialog";
export { Dropdown } from "./ui/Dropdown";
export type { DropdownProps, MenuItem } from "./ui/Dropdown";
export { Tooltip } from "./ui/Tooltip";
export type { TooltipProps } from "./ui/Tooltip";

// Navigation
export { Tabs } from "./layout/Tabs";
export type { TabsProps, TabItem } from "./layout/Tabs";
export { Pagination, usePaged } from "./ui/Pagination";
export type { PaginationProps, Paged } from "./ui/Pagination";
export { Stepper } from "./ui/Stepper";
export type { StepperProps, StepperStep } from "./ui/Stepper";
export { Accordion, AccordionItem } from "./ui/Accordion";
export type { AccordionItemProps } from "./ui/Accordion";
export { Flow } from "./ui/Flow";
export type { FlowProps } from "./ui/Flow";

// Data display
export { Card, CardLink } from "./ui/Card";
export type { CardProps, CardLinkProps } from "./ui/Card";
export { Chip } from "./ui/Chip";
export type { ChipProps } from "./ui/Chip";
export { Avatar, AvatarGroup, avatarColor, initialsOf } from "./ui/Avatar";
export type { AvatarProps, AvatarGroupProps } from "./ui/Avatar";
export { Thumbnail } from "./ui/Thumbnail";
export type { ThumbnailProps } from "./ui/Thumbnail";
export { Markdown, markdownText } from "./ui/Markdown";
export type { MarkdownProps } from "./ui/Markdown";
export { Expandable } from "./ui/Expandable";
export type { ExpandableProps } from "./ui/Expandable";
export { CapIcon } from "./ui/CapIcon";

// ---------------------------------------------------------------------------------------------------------------------
// Layout: frames for an app and its panels
// ---------------------------------------------------------------------------------------------------------------------

export { Stack, Group } from "./ui/Stack";
export type { StackProps, GroupProps, Space } from "./ui/Stack";
export { Shell, HeaderBar } from "./layout/Shell";
export type { ShellProps, HeaderBarProps } from "./layout/Shell";
export { Panel, PanelBox } from "./layout/Panel";
export type { PanelProps, PanelBoxProps } from "./layout/Panel";
export { MORE_ID, ActionBar, ActionPanels, ActionPanelsPlaceholder } from "./layout/ActionBar";
export type { ActionBarProps, ActionPanelsProps, ActionItem } from "./layout/ActionBar";
export { MapOverlay } from "./layout/MapOverlay";
export type { MapOverlayProps, OverlayPosition } from "./layout/MapOverlay";
export { PageHeader } from "./layout/PageHeader";
export type { PageHeaderProps } from "./layout/PageHeader";

// ---------------------------------------------------------------------------------------------------------------------
// Catalog: the provider every map and data component reads from
// ---------------------------------------------------------------------------------------------------------------------

export { PortolanProvider, MapScope, usePortolan, useCollection, useItems, useMap, isExternal, EXTERNAL_FIELD } from "./context/PortolanContext";
export type { PortolanContextValue, PortolanProviderProps, CatalogRefreshOptions, TimeSummary } from "./context/PortolanContext";
export { CatalogBrowser, collectionKind } from "./components/CatalogBrowser";
export type { CatalogBrowserProps } from "./components/CatalogBrowser";
export { CollectionGallery } from "./components/CollectionGallery";
export type { CollectionGalleryProps } from "./components/CollectionGallery";
export { CollectionThumbnail } from "./ui/CollectionThumbnail";
export type { CollectionThumbnailProps } from "./ui/CollectionThumbnail";
export { CatalogUpdateNotice } from "./components/CatalogUpdateNotice";
export type { CatalogUpdateNoticeProps } from "./components/CatalogUpdateNotice";
export { autoThumbnail, peekThumbnail } from "./catalog/thumbnails";
export type { ThumbnailOptions } from "./catalog/thumbnails";
export { clearThumbnailCache, configureThumbnailCache } from "./catalog/thumbnailStore";
export type { ThumbnailCacheOptions } from "./catalog/thumbnailStore";

// ---------------------------------------------------------------------------------------------------------------------
// Map and layers
// ---------------------------------------------------------------------------------------------------------------------

export { Map, DEFAULT_BASEMAP, BLANK_STYLE } from "./components/Map";
export type { MapProps } from "./components/Map";
export { CatalogLayers, CollectionLayer, StaticCollectionLayer, PMTilesLayer, COGLayer, WarpedCOGLayer, GeoParquetLayer } from "./components/layers";
export type {
  CatalogLayersProps,
  CollectionLayerProps,
  PMTilesLayerProps,
  COGLayerProps,
  WarpedCOGLayerProps,
  GeoParquetLayerProps,
} from "./components/layers";
export { Legend, MapLegend } from "./components/Legend";
export type { LegendProps, MapLegendProps } from "./components/Legend";
export { FeatureInfo } from "./components/FeatureInfo";
export type { FeatureInfoProps } from "./components/FeatureInfo";
export { HoverInfo } from "./components/HoverInfo";
export type { HoverInfoProps } from "./components/HoverInfo";
export { MapLoading } from "./components/MapLoading";
export type { MapLoadingProps } from "./components/MapLoading";
export { MapProblems } from "./components/MapProblems";
export type { MapProblemsProps } from "./components/MapProblems";
export { CompareMaps } from "./components/CompareMaps";
export type { CompareMapsProps, CompareMode, CompareSide, CompareSideOptions } from "./components/CompareMaps";
export { PointForecast } from "./components/PointForecast";
export type { PointForecastProps } from "./components/PointForecast";
export { PlaceSearch, goToPlace } from "./places/PlaceSearch";
export type { PlaceSearchProps } from "./places/PlaceSearch";
export { applyJoin, useJoinTable, setJoinedState, setJoinedStep } from "./components/useTableJoin";

// Time: sliders and the layers they drive
export { TimeSlider, CatalogTimeSlider, TimeTicks } from "./components/TimeSlider";
export type { TimeSliderProps, CatalogTimeSliderProps } from "./components/TimeSlider";
export { PeriodTimeSlider } from "./components/PeriodTimeSlider";
export type { PeriodTimeSliderProps } from "./components/PeriodTimeSlider";
export { FeatureTimeline } from "./components/FeatureTimeline";
export type { FeatureTimelineProps } from "./components/FeatureTimeline";
export { TimeSeriesLayer } from "./components/TimeSeriesLayer";
export type { TimeSeriesLayerProps } from "./components/TimeSeriesLayer";
export { AnimatedRasterLayer } from "./components/AnimatedRasterLayer";
export type { AnimatedRasterLayerProps } from "./components/AnimatedRasterLayer";
export { AnimatedRasterGL, zoomFade } from "./components/animatedRaster";
export { WindLayer } from "./components/WindLayer";
export type { WindLayerProps } from "./components/WindLayer";
export { WindParticlesGL } from "./components/windParticles";

// Map tools
export { LayerList } from "./tools/LayerList";
export type { LayerListProps } from "./tools/LayerList";
export { SymbologyPanel } from "./tools/SymbologyPanel";
export type { SymbologyPanelProps } from "./tools/SymbologyPanel";
export { BasemapGallery, DEFAULT_BASEMAPS } from "./tools/BasemapGallery";
export type { BasemapGalleryProps, BasemapOption } from "./tools/BasemapGallery";
export type { BasemapStyle } from "./tools/basemapOptions";
export { BasemapProvider, SiteBasemapSettings, useBasemaps, basemapOption, resolveBasemapStyle } from "./basemaps/BasemapContext";
export { styleOrigins } from "./catalog/basemaps";
export type { BasemapContextValue, BasemapProviderProps } from "./basemaps/BasemapContext";
export { BasemapPreview } from "./basemaps/BasemapPreview";
export type { BasemapPreviewProps } from "./basemaps/BasemapPreview";
export { BasemapsFields, basemapRowProblems } from "./portal/basemapsEditor";
export type { BasemapsFieldsProps } from "./portal/basemapsEditor";
export { pmtilesBasemapStyle, PUBLIC_BASEMAP_ASSETS } from "./catalog/protomaps";
export type { PmtilesStyleOptions } from "./catalog/protomaps";
export { Bookmarks } from "./tools/Bookmarks";
export type { BookmarksProps, Bookmark } from "./tools/Bookmarks";
export { Measure } from "./tools/Measure";
export type { MeasureProps } from "./tools/Measure";
export { Coordinates } from "./tools/Coordinates";
export type { CoordinatesProps } from "./tools/Coordinates";
export { ExportImage } from "./tools/ExportImage";
export type { ExportImageProps } from "./tools/ExportImage";
export { ShareButton, UrlStateSync, parseHash, formatHash } from "./tools/ShareLink";
export type { ShareButtonProps } from "./tools/ShareLink";
export { EmbedButton } from "./tools/EmbedButton";
export type { EmbedButtonProps } from "./tools/EmbedButton";
export { SharePanel } from "./tools/SharePanel";
export type { SharePanelProps } from "./tools/SharePanel";
export { embedUrl, embedSnippet, parseEmbedHash } from "./tools/embed";
export type { EmbedState, EmbedSnippetOptions } from "./tools/embed";
export { DownloadPanel } from "./components/DownloadPanel";
export type { DownloadPanelProps } from "./components/DownloadPanel";

// ---------------------------------------------------------------------------------------------------------------------
// Data: tables, charts and item pages from a collection's own files
// ---------------------------------------------------------------------------------------------------------------------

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
export { CollectionInfo } from "./data/CollectionInfo";
export type { CollectionInfoProps } from "./data/CollectionInfo";
export { ItemDetails, ItemSkeleton } from "./data/ItemDetails";
export type { ItemDetailsProps } from "./data/ItemDetails";
export { DataUrls, CopyList, CopyRow } from "./data/DataUrls";
export type { DataUrlsProps, CopyListProps } from "./data/DataUrls";
export { useFeatureRows, guessLabelColumn, numericValues, zoomToRow } from "./data/useFeatureRows";
export type { FeatureRow, FeatureRowsState, UseFeatureRowsOptions } from "./data/useFeatureRows";

// ---------------------------------------------------------------------------------------------------------------------
// Discovery: a catalog as a searchable marketplace
// ---------------------------------------------------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------------------------------------------------
// Sign-in and access, with any auth provider through an AuthAdapter
// ---------------------------------------------------------------------------------------------------------------------

export { AuthProvider, useAuth, useAuthFetch, useDemoAuth, hasRole, canAccess, collectionAccess } from "./auth/AuthContext";
export type { AuthAdapter, AuthUser, AuthProviderProps, AuthFetchOptions, CollectionAccess } from "./auth/AuthContext";
export { SignedIn, SignedOut, Can, UserMenu, AccessBadge, displayName } from "./auth/components";
export type { CanProps, UserMenuProps, AccessBadgeProps } from "./auth/components";

// ---------------------------------------------------------------------------------------------------------------------
// Portal: members, roles, groups, sharing and the site's own pages, with a backend through a PortalAdapter
// ---------------------------------------------------------------------------------------------------------------------

export { PortalProvider, usePortal, useOptionalPortal, usePortalQuery } from "./portal/PortalContext";
export type { PortalContextValue, PortalProviderProps, PortalQuery } from "./portal/PortalContext";
export { ShareDialog } from "./portal/ShareDialog";
export type { ShareDialogProps } from "./portal/ShareDialog";
export { FileLinksDialog, signedFileUrl } from "./portal/fileLinks";
export { AccessTokens } from "./portal/tokens";
export type { AccessTokensProps } from "./portal/tokens";
export type { FileLinksDialogProps } from "./portal/fileLinks";
export { ChangeOwnerDialog } from "./portal/ChangeOwnerDialog";
export type { ChangeOwnerDialogProps } from "./portal/ChangeOwnerDialog";
export { GroupCard, GroupsBrowser, GroupFormDialog, GroupMembers } from "./portal/groups";
export type { GroupCardProps, GroupsBrowserProps, GroupFormDialogProps, GroupMembersProps } from "./portal/groups";
export { GroupPage } from "./portal/GroupPage";
export type { GroupPageProps } from "./portal/GroupPage";
export { MembersTable, InviteDialog, InviteMembersDialog, RoleSelect } from "./portal/members";
export type { MembersTableProps, InviteDialogProps, RoleSelectProps } from "./portal/members";
export { BulkInviteDialog, sendInvitations } from "./portal/bulkInvite";
export type { BulkInviteDialogProps } from "./portal/bulkInvite";
export { MyContent, BulkShareDialog, sharingSummary } from "./portal/content";
export type { MyContentProps, BulkShareDialogProps } from "./portal/content";
export { ItemDetailsEditor } from "./portal/itemEditor";
export type { ItemDetailsEditorProps } from "./portal/itemEditor";
export { AccountSettings } from "./portal/settings";
export type { AccountSettingsProps } from "./portal/settings";
export { OrganizationPage } from "./portal/organization";
export type { OrganizationPageProps, OrganizationSection } from "./portal/organization";
export { FeaturedContent, FeaturedEditor, FeaturedPicks } from "./portal/featured";
export type { FeaturedContentProps, FeaturedEditorProps, FeaturedPicksProps } from "./portal/featured";
export { HomePage, HomeFields, HomeStats, homeImageOk, useHomeText } from "./portal/home";
export type { HomePageProps, HomeFieldsProps } from "./portal/home";
export { HomePreview } from "./portal/homePreview";
export type { HomePreviewProps } from "./portal/homePreview";
export { SiteEditor, SiteSettings, BrandImageField, AccentPicker, BRAND_SWATCHES } from "./portal/site";
export type { SiteEditorProps, SiteSettingsProps, BrandImageFieldProps, AccentPickerProps } from "./portal/site";
export { CatalogPanel } from "./portal/catalogPanel";
export type { CatalogPanelProps } from "./portal/catalogPanel";
export { CatalogGradeCard } from "./portal/catalogGrade";
export type { CatalogGradeCardProps } from "./portal/catalogGrade";
export { useSiteBrand, useApplySiteBrand, previewSiteBrand } from "./portal/brand";
export { SiteBanner, bannerShowing, bannerKey } from "./portal/SiteBanner";
export type { SiteBannerProps } from "./portal/SiteBanner";
// Backends: over HTTP, in memory, or the rules as a function a server runs
export { createHttpPortal } from "./portal/http";
export type { HttpPortalOptions, PortalFeature } from "./portal/http";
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
  errorPagesFields,
  ERROR_PAGE_KINDS,
} from "./portal/engine";
export type { PortalEngine, PortalEngineOptions, PortalState, NewItem, SignInClaims, ClaimResult } from "./portal/engine";
export {
  BUILT_IN_ROLES,
  privilegesOf,
  can,
  canEditItem,
  canManageGroup,
  rolesWithin,
  shareLevels,
  widerAccess,
  accessLabel,
  roleWords,
} from "./portal/privileges";
export { PortalError } from "./portal/types";
export type * from "./portal/types";
export { brandColorVars, brandImageOk, brandColorOk, contrastRatio, readableAccent, siteBrandFields, BRAND_DATA_URL_MAX } from "./portal/brandCore";
export { THEME_TOKENS, themeStyle, themeCss, accentTheme } from "./theme";
export type { RegolithTheme, ThemeToken } from "./theme";
export { applyItemDetails, itemDetailsFields, itemDetailsOf, parseTags, SUMMARY_MAX } from "./portal/itemDetails";

// ---------------------------------------------------------------------------------------------------------------------
// Web maps: saved arrangements of catalog layers
// ---------------------------------------------------------------------------------------------------------------------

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
export type { SaveMapDialogProps, WebMapSavePanelProps } from "./webmap/SaveMap";
export { WebMapItem } from "./webmap/WebMapItem";
export type { WebMapItemProps } from "./webmap/WebMapItem";
export { AddDataDialog, MapLayersPanel } from "./webmap/AddData";
export type { AddDataDialogProps } from "./webmap/AddData";

// ---------------------------------------------------------------------------------------------------------------------
// Templates: whole apps from a catalog URL, and the site bar they share
// ---------------------------------------------------------------------------------------------------------------------

export { AppProviders, SiteBar, textIn } from "./templates/AppFrame";
export type { AppBaseProps, SiteLink, SiteHome } from "./templates/AppFrame";
export { LanguageMenu, CatalogLanguageProvider, useCatalogLanguage, languageName } from "./templates/LanguageMenu";
export { I18nProvider, useT, useI18n, INTERFACE_LANGUAGES, matchLanguage } from "./i18n/I18n";
export type { I18nProviderProps, InterfaceLanguage } from "./i18n/I18n";
export { translate, english } from "./i18n/core";
export type { LocalText, Messages, Translate } from "./i18n/core";
export { formatMessage } from "./i18n/format";
export type { MessageValues } from "./i18n/format";
export { en as englishMessages } from "./i18n/messages";
export type { MessageKey } from "./i18n/messages";
export { SitePage, useSiteNav, portalHash } from "./templates/site";
export type { SitePageProps, SiteNavOptions, SiteNav, SiteSection, PortalSection } from "./templates/site";
export { SiteFooter } from "./portal/SiteFooter";
export { ErrorPage, ERROR_PAGE_STATUS } from "./portal/ErrorPage";
export type { ErrorPageProps, ErrorPageSubject } from "./portal/ErrorPage";
export { CatalogExplorerApp, webMapPageUrl } from "./templates/CatalogExplorerApp";
export type { CatalogExplorerAppProps } from "./templates/CatalogExplorerApp";
export { CatalogPortalApp } from "./templates/CatalogPortalApp";
export type { CatalogPortalAppProps } from "./templates/CatalogPortalApp";
export { DataViewerApp } from "./templates/DataViewerApp";
export type { DataViewerAppProps } from "./templates/DataViewerApp";
export { TimeViewerApp } from "./templates/TimeViewerApp";
export type { TimeViewerAppProps } from "./templates/TimeViewerApp";
export { DashboardApp } from "./templates/DashboardApp";
export type { DashboardAppProps } from "./templates/DashboardApp";
export { StoryMapApp, activeChapterIndex } from "./templates/StoryMapApp";
export type { StoryMapAppProps, StoryChapter } from "./templates/StoryMapApp";
export { EmbedMapApp } from "./templates/EmbedMapApp";
export type { EmbedMapAppProps } from "./templates/EmbedMapApp";

// ---------------------------------------------------------------------------------------------------------------------
// Headless core (also "@earthal-labs/regolith-ui/core"), plus the readers that load on first use
// ---------------------------------------------------------------------------------------------------------------------

export * from "./core";
export { StaticSiteProvider, useStaticSite } from "./portal/StaticSite";
export { readGeoParquet, readGeoParquetCached, mapGeometry } from "./catalog/geoparquet";
export type { ReadGeoParquetOptions } from "./catalog/geoparquet";
export { openParquetPager, ParquetTooLargeError } from "./catalog/parquetPages";
export type { ParquetPager, ParquetPageRow, ParquetQueryOptions } from "./catalog/parquetPages";
export { orderRows } from "./catalog/tableOrder";
export type { ColumnRanks } from "./catalog/tableOrder";
export { registerProtocols, getPMTiles, colorCog } from "./protocols";
export { readTable, loadJoinTable, joinFromCollection, autoJoinColor, groupByTime, joinColumns, joinColorExpression } from "./catalog/table";
export type { TableJoin, CatalogJoinSpec, JoinColor, JoinedTable, TableRow } from "./catalog/table";
