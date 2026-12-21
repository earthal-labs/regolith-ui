// Headless core: plain TypeScript, no React and no map. Safe in Node, workers and tests.
export {
  loadCatalog,
  loadItems,
  flattenCollections,
  pruneCatalog,
  parseCollection,
  parseItem,
  parseAsset,
  fetchJson,
  languageOf,
  sameLanguage,
} from "./catalog/load";
export type { FetchLike, LoadOptions } from "./catalog/load";
export { checkCatalog, formatCatalogCheck, isPartialRead } from "./catalog/check";
export type { CatalogCheckReport, CatalogCheckFinding, CatalogCheckOptions, CheckLevel } from "./catalog/check";
export {
  renderPath,
  downloadableAssets,
  bboxIntersects,
  formatBytes,
  formatLabel,
  isPMTiles,
  isCOG,
  isGeoParquet,
  isWebMercator,
  MAX_DRAW_BYTES,
} from "./catalog/render";
export { cleanSiteContent, siteFeatured } from "./catalog/siteContent";
export type { SiteContent } from "./catalog/siteContent";
export { assetCrs, knownCrs, epsgNumber, isLonLatCrs, crsConverter, listsProjection, WEB_MERCATOR_CODES } from "./catalog/crs";
export type { CrsDefinition, CrsConverter } from "./catalog/crs";
export { warpCog, warpGrid, warpIndices, colorWarped, MAX_WARP_SIZE, WARP_READ_WIDTH } from "./catalog/reproject";
export type { SourceRaster, WarpGrid, WarpedRaster } from "./catalog/reproject";
export { prepareStyle, fallbackVectorLayers, namespaceFor, LAYER_META_KEY } from "./catalog/style";
export type { PreparedStyle } from "./catalog/style";
export { legendFromLayers, legendFromColor, legendFromClasses, formatValue } from "./catalog/legend";
export type { LegendEntry, LegendSection, LegendSymbol } from "./catalog/legend";
export {
  toInstant,
  instantMs,
  canonicalTimes,
  mergeTimeLists,
  timePositions,
  stepDay,
  needsMonth,
  fitTicks,
  itemTimes,
  itemsAt,
  nearestIndex,
  stepIndexAt,
  formatTime,
  shortTime,
  shortDay,
  shortHour,
  timeScale,
  timeTicks,
  periodKey,
  groupTimes,
  isSummaryItem,
  summaryItemAt,
  stepItems,
} from "./catalog/time";
export type { ShortTimeOptions, TimeScale, TimeTick } from "./catalog/time";
export { zoomRange, inZoomRange, narrowLayerZoom, animationOf } from "./catalog/zoom";
export type { ZoomRange, AnimationSpec } from "./catalog/zoom";
export { viewerConfig, resolveStartView, catalogStartView, VIEWER_TOOLS } from "./catalog/viewer";
export { gradeCatalog } from "./catalog/grade";
export type { CatalogGrade, CatalogAreaGrade, CatalogGradeLetter, GradeArea, GradeNote, GradeFinding } from "./catalog/grade";
export {
  basemapKind,
  tileTemplate,
  rasterTilesStyle,
  basemapUrlOk,
  basemapSpecProblem,
  cleanBasemapSpecs,
  cleanBasemapSettings,
  basemapRequestAllowed,
  basemapOrigins,
  BASEMAP_RESOURCES,
  PMTILES_FLAVORS,
} from "./catalog/basemaps";
export type { BasemapKind, BasemapSpec, BasemapSettings, PmtilesFlavor } from "./catalog/basemaps";
export { itemsMirrorUrl, loadItemsFromMirror } from "./catalog/items";
export type { ViewerConfig, ViewerTool, ViewerBookmark, StartView, ResolvedStartView } from "./catalog/viewer";
export { decodeRasterFrame, frameLevels, rampRGBA } from "./catalog/rasterFrames";
export type { RasterFrame } from "./catalog/rasterFrames";
export { sampleCogAt, samplePointSeries, pixelAt, physicalValue, toMercator } from "./catalog/pointSample";
export type { PointValue } from "./catalog/pointSample";
export { bandInfo, decodeWindFrame, sampleWind, toMetresPerSecond, windOf, windRamp } from "./catalog/wind";
export type { BandInfo, WindBandRef, WindComponent, WindFrame, WindGrid, WindSpec } from "./catalog/wind";
export type { TimePeriod } from "./catalog/time";
export { resolveHref, resolveSourceUrl, safeHref } from "./catalog/url";
export type * from "./catalog/types";
export { columnLabel } from "./catalog/types";
export { conditionsToFilter, evaluateFilter, filterableColumns, isNumericColumn } from "./catalog/filter";
export type { FilterCondition } from "./catalog/filter";
export { distance, pathLength, ringArea, formatDistance, formatArea, geometryBBox, unionBBox, formatLngLat, zoomToBBox, EARTH_RADIUS_M } from "./catalog/geo";
export type { FitsBounds } from "./catalog/geo";
export { photonGeocoder, parsePhotonFeature, PLACE_ZOOM } from "./places/geocoder";
export type { Geocoder, GeocodeOptions, PlaceResult, PlaceKind, PhotonOptions } from "./places/geocoder";
export { COLORMAPS, colormapColors, rasterRamp, seriesRamp, itemsRamp, rampColorFunction, rampLegend, rampTable } from "./catalog/colormap";
export type { RasterRamp } from "./catalog/colormap";
export {
  CATEGORY_COLORS,
  CLASS_METHODS,
  PANEL_RAMPS,
  STRETCH_METHODS,
  SYMBOLOGY_TYPES,
  classBreaks,
  classColors,
  cleanSymbology,
  displayLUT,
  histogram,
  jenksBreaks,
  levelValues,
  parseSymbology,
  quantile,
  rampColorAt,
  rampColors,
  rampGradient,
  rasterSymbologyRamp,
  stretchRange,
  symbolizeLayers,
  symbologyOf,
  symbologyPaint,
  uniqueCategories,
  valueStats,
  vectorColor,
} from "./catalog/symbology";
export type { ClassMethod, StretchMethod, Symbology, SymbologyCategory, SymbologyType, ValueStats, WindSymbology } from "./catalog/symbology";
export type { SymbologyField, SymbologyTarget, VectorGeometry } from "./catalog/symbologyTarget";
export {
  datasetFacts,
  discover,
  isListed,
  facetOptions,
  searchScore,
  spanLabel,
  toggleFacet,
  agoLabel,
  freshnessLabel,
  FACET_TITLES,
  FACET_KEYS,
  kindLabel,
} from "./catalog/discovery";
export type { CatalogSort, DatasetFacts, DatasetKind, DiscoverOptions, FacetKey, FacetOption, FacetSelection } from "./catalog/discovery";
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
  settingsFields,
  profileFields,
  mapFields,
  footerFields,
  bannerFields,
  BANNER_MAX,
  errorPagesFields,
  ERROR_PAGE_KINDS,
} from "./portal/engine";
export type { PortalEngine, PortalEngineOptions, PortalState, NewItem, SignInClaims, ClaimResult } from "./portal/engine";
export { createHttpPortal } from "./portal/http";
export { parseCsv, toCsv, planInvites, inviteTemplateCsv, MAX_CSV_INVITES } from "./portal/csv";
export type { InviteRow, InviteRowStatus, InvitePlan, PlanInvitesOptions } from "./portal/csv";
export type { HttpPortalOptions, PortalFeature } from "./portal/http";
export { PortalError } from "./portal/types";
export type * from "./portal/types";
export { brandColorVars, brandImageOk, brandColorOk, contrastRatio, readableAccent, siteBrandFields, BRAND_DATA_URL_MAX } from "./portal/brandCore";
export { THEME_TOKENS, themeStyle, themeCss, accentTheme } from "./theme";
export type { RegolithTheme, ThemeToken } from "./theme";
export { applyItemDetails, itemDetailsFields, itemDetailsOf, parseTags, SUMMARY_MAX } from "./portal/itemDetails";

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

// Interface text: the English messages, the message syntax and a translate function for code outside React.
export { translate, english } from "./i18n/core";
export type { Messages, Translate } from "./i18n/core";
export { formatMessage } from "./i18n/format";
export type { MessageValues } from "./i18n/format";
export { en as englishMessages } from "./i18n/messages";
export type { MessageKey } from "./i18n/messages";
