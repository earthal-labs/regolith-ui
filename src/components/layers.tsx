import type { FilterSpecification, StyleSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { readGeoParquetCached } from "../catalog/geoparquet";
import { renderPath, unlistedRaster } from "../catalog/render";
import { fallbackVectorLayers, namespaceFor, prepareStyle } from "../catalog/style";
import { autoJoinColor, joinFromCollection, type TableJoin } from "../catalog/table";
import type { PortolanCollection, TableColumn } from "../catalog/types";
import { useRasterSymbologyTarget, useVectorSymbology } from "./useSymbology";
import { rasterSymbologyRamp } from "../catalog/symbology";
import { useCollection, usePortolan } from "../context/PortolanContext";
import { colorCog, getPMTiles } from "../protocols";
import { rasterRamp, type RasterRamp } from "../catalog/colormap";
import { animationOf } from "../catalog/zoom";
import { AnimatedRasterLayer } from "./AnimatedRasterLayer";
import { WindLayer } from "./WindLayer";
import { windOf } from "../catalog/wind";
import { TimeSeriesLayer } from "./TimeSeriesLayer";
import { applyJoin, useJoinTable, useTableJoin } from "./useTableJoin";
import { cogLayerSet } from "./cogLayerSet";
import { warpedLayerSet } from "./warpedLayerSet";
import type { CrsDefinition } from "../catalog/crs";
import { useJson } from "./useJson";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import { firstBasemapSymbol, useMapLayers, type LayerSet } from "./useMapLayers";
import { useT } from "../i18n/I18n";
import { useProjectionMissing } from "./useProjectionMissing";

interface CommonLayerProps {
  /** Collection this layer belongs to; used for ids, legend and feature info. Defaults to the URL. */
  collectionId?: string;
  /** 0 to 1. */
  opacity?: number;
  /** MapLibre filter expression, combined with the style's own filters. */
  filter?: FilterSpecification;
}

/** Catalog columns describing a layer's fields: its own collection's, plus the tiles' collection's for a join. */
function useColumns(collectionId: string): TableColumn[] | undefined {
  const { getCollection } = usePortolan();
  const own = getCollection(collectionId);
  const tilesFrom = own ? joinFromCollection(own)?.tilesFrom : undefined;
  const tiles = tilesFrom && tilesFrom !== collectionId ? getCollection(tilesFrom) : undefined;
  return useMemo(() => [...(own?.columns ?? []), ...(tiles?.columns ?? [])], [own, tiles]);
}

function useReportProblem(id: string, problem: string | null) {
  const { setProblem } = usePortolan();
  useEffect(() => {
    setProblem(id, problem);
    return () => setProblem(id, null);
  }, [id, problem, setProblem]);
}

export interface PMTilesLayerProps extends CommonLayerProps {
  /** URL of the .pmtiles archive. */
  url: string;
  /** URL of a MapLibre style JSON for it (e.g. a Portolan style asset). Without one, a plain style is generated. */
  styleUrl?: string;
  /** Colour features from a table joined on a key, following the shared time; FeatureInfo shows the joined values. */
  join?: TableJoin;
}

/** Vector tiles from a PMTiles archive, drawn with the collection's MapLibre style or a plain fallback. */
export function PMTilesLayer({ url, styleUrl, collectionId = url, opacity, filter, join }: PMTilesLayerProps): null {
  const style = useJson<StyleSpecification>(styleUrl);
  const [vectorLayers, setVectorLayers] = useState<string[] | null>(null);
  const [tileFields, setTileFields] = useState<Record<string, string> | undefined>(undefined);
  const [problem, setLocalProblem] = useState<string | null>(null);
  const tr = useRef(useT());
  tr.current = useT();
  const joinKey = join ? JSON.stringify(join) : "";
  // A join without a colour gets a ramp over its data, so wait for the table before drawing. (The table is cached,
  // so reading it here too for the Symbology panel costs nothing extra.)
  const { table } = useJoinTable(join);
  const effective = useMemo(
    () => (join && !join.color && table ? { ...join, color: autoJoinColor(join, table) } : join),
    // join is compared by value through joinKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [joinKey, table],
  );
  const waiting = !!join && !join.color && !table;

  useEffect(() => {
    let live = true;
    getPMTiles(url)
      .getMetadata()
      .then((meta) => {
        const layers = (meta as { vector_layers?: { id: string; fields?: Record<string, string> }[] }).vector_layers ?? [];
        if (!live) return;
        setVectorLayers(layers.map((l) => l.id));
        // The tiles' own field list, for the Symbology panel.
        setTileFields(Object.assign({}, ...layers.map((l) => l.fields ?? {})) as Record<string, string>);
      })
      // With a style the layers are known anyway: a metadata failure only costs the field list.
      .catch(
        (e: unknown) => live && !styleUrl && setLocalProblem(tr.current("layer.readFailed", { url, message: e instanceof Error ? e.message : String(e) })),
      );
    return () => {
      live = false;
    };
  }, [url, styleUrl]);

  const set = useMemo<LayerSet | null>(() => {
    if (styleUrl) {
      return style.data && !waiting ? applyJoin(prepareStyle(style.data, styleUrl, collectionId), effective) : null;
    }
    if (!vectorLayers || waiting) return null;
    const sourceId = `${namespaceFor(collectionId)}/pmtiles`;
    return applyJoin(
      {
        sources: { [sourceId]: { type: "vector", url: `pmtiles://${url}` } },
        layers: fallbackVectorLayers(sourceId, vectorLayers, collectionId),
      },
      effective,
    );
  }, [styleUrl, style.data, vectorLayers, url, collectionId, effective, waiting]);

  const joinProblem = useTableJoin(collectionId, set, effective);
  useReportProblem(collectionId, style.error ? style.error.message : (problem ?? joinProblem));
  const vector = useVectorSymbology(collectionId, set, { columns: useColumns(collectionId), tileFields, join, table });
  useMapLayers(collectionId, set, opacity, filter, vector);
  return null;
}

export interface COGLayerProps extends CommonLayerProps {
  /** URL of a Cloud Optimized GeoTIFF in Web Mercator (EPSG:3857). */
  url: string;
  /** Colour a single-band COG with a ramp (see `rasterRamp`). Without one, the COG's own colours are drawn. */
  ramp?: RasterRamp;
}

/** A Cloud Optimized GeoTIFF, drawn in the browser with its own colours or colour table, or a ramp for single-band data. */
export function COGLayer({ url, collectionId = url, opacity, ramp }: COGLayerProps): null {
  const rampKey = ramp ? JSON.stringify(ramp) : "";
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // The colouring must be in place before the first tile is requested.
    void colorCog(url, ramp).then(() => live && setReady(`${url}\n${rampKey}`));
    return () => {
      live = false;
    };
    // ramp is compared by value through rampKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, rampKey]);
  const set = useMemo<LayerSet | null>(
    () => (ready === `${url}\n${rampKey}` ? cogLayerSet(url, collectionId, ramp) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, url, collectionId, rampKey],
  );
  useMapLayers(collectionId, set, opacity);
  return null;
}

/** A collection's COG with the symbology in effect, registered with the Symbology panel. */
function StaticCOG({
  url,
  collectionId,
  opacity,
  base,
  crs,
}: {
  url: string;
  collectionId: string;
  opacity?: number;
  base: RasterRamp | undefined;
  crs?: CrsDefinition;
}) {
  const { symbologyFor } = usePortolan();
  useRasterSymbologyTarget(collectionId, base, url, crs);
  const sym = symbologyFor(collectionId);
  const ramp = useMemo(() => (base ? rasterSymbologyRamp(base, sym) : undefined), [base, sym]);
  if (crs) return <WarpedCOGLayer url={url} crs={crs} collectionId={collectionId} opacity={opacity} ramp={ramp} />;
  return <COGLayer url={url} collectionId={collectionId} opacity={opacity} ramp={ramp} />;
}

export interface WarpedCOGLayerProps extends COGLayerProps {
  /** The COG's coordinate reference system (see `assetCrs`). */
  crs: CrsDefinition;
}

/**
 * A Cloud Optimized GeoTIFF in another projection, warped to Web Mercator in the browser: an overview about a screen
 * wide is read over range requests and drawn as one image, so zooming far in shows less detail than the file holds.
 */
export function WarpedCOGLayer({ url, crs, collectionId = url, opacity, ramp }: WarpedCOGLayerProps): null {
  const t = useT();
  const rampKey = ramp ? JSON.stringify(ramp) : "";
  const crsKey = typeof crs === "string" ? crs : JSON.stringify(crs);
  const [set, setSet] = useState<LayerSet | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    warpedLayerSet(url, crs, collectionId, ramp).then(
      (next) => live && (setSet(next), setProblem(null)),
      (e: unknown) => live && setProblem(t("render.warpFailed", { message: e instanceof Error ? e.message : String(e) })),
    );
    return () => {
      live = false;
    };
    // crs and ramp are compared by value through their keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, crsKey, collectionId, rampKey, t]);
  useReportProblem(collectionId, problem);
  useMapLayers(collectionId, set, opacity);
  return null;
}

export interface GeoParquetLayerProps extends CommonLayerProps {
  /** URL of a small GeoParquet file (read whole in the browser). */
  url: string;
  /** MapLibre style JSON whose source points at the .parquet file. Without one, a plain style is generated. */
  styleUrl?: string;
}

/** A small GeoParquet file read in the browser and drawn as GeoJSON. */
export function GeoParquetLayer({ url, styleUrl, collectionId = url, opacity, filter }: GeoParquetLayerProps) {
  const style = useJson<StyleSpecification>(styleUrl);
  const [data, setData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [problem, setLocalProblem] = useState<string | null>(null);
  const tr = useRef(useT());
  tr.current = useT();

  useEffect(() => {
    let live = true;
    setData(null);
    readGeoParquetCached(url)
      .then((fc) => live && setData(fc))
      .catch((e: unknown) => live && setLocalProblem(tr.current("layer.readFailed", { url, message: e instanceof Error ? e.message : String(e) })));
    return () => {
      live = false;
    };
  }, [url]);

  const set = useMemo<LayerSet | null>(() => {
    if (!data) return null;
    if (styleUrl) {
      if (!style.data) return null;
      const prepared = prepareStyle(style.data, styleUrl, collectionId);
      for (const { id } of prepared.parquetSources) prepared.sources[id] = { type: "geojson", data };
      return prepared;
    }
    const sourceId = `${namespaceFor(collectionId)}/geoparquet`;
    return {
      sources: { [sourceId]: { type: "geojson", data } },
      layers: fallbackVectorLayers(sourceId, [undefined], collectionId),
    };
  }, [data, styleUrl, style.data, collectionId]);

  useReportProblem(collectionId, style.error ? style.error.message : problem);
  const vector = useVectorSymbology(collectionId, set, { columns: useColumns(collectionId), features: data?.features });
  useMapLayers(collectionId, set, opacity, filter, vector);
  return null;
}

export interface CollectionLayerProps {
  /** Id of a collection in the provider's catalog. */
  collectionId: string;
  /** Style asset key to use; defaults to the one chosen in the provider, then the collection's default. */
  styleKey?: string;
  /** Defaults to the opacity set in the provider (LayerList). */
  opacity?: number;
  /** Defaults to the filter set in the provider (FeatureFilter). */
  filter?: FilterSpecification;
  /** For a PMTiles collection: colour features from a table joined on a key (see PMTilesLayer). */
  join?: TableJoin;
}

/** The chosen style, else the default (styles are sorted default first). */
function chooseStyle(collection: PortolanCollection, key: string | undefined) {
  return (key ? collection.styles.find((s) => s.key === key) : undefined) ?? collection.styles[0];
}

/**
 * Draws one collection the way the Portolan spec says: its `visual` asset if it has one, otherwise its source data,
 * with its default (or chosen) style. A collection whose items are a time series (two or more dates) is drawn one
 * step at a time with `TimeSeriesLayer`, following the provider's time.
 */
export function CollectionLayer(props: CollectionLayerProps): ReactElement | null {
  const collection = useCollection(props.collectionId);
  const series = collection && (collection.itemLinks.length > 1 || renderPath(collection).kind === "items");
  if (collection && windOf(collection) && collection.itemLinks.length > 0) {
    const plain = series ? (
      <TimeSeriesLayer collectionId={props.collectionId} fallback={<StaticCollectionLayer {...props} />} />
    ) : (
      <StaticCollectionLayer {...props} />
    );
    return <WindLayer collectionId={props.collectionId} fallback={plain} />;
  }
  if (series && animationOf(collection)) {
    const steps = <TimeSeriesLayer collectionId={props.collectionId} fallback={<StaticCollectionLayer {...props} />} />;
    return <AnimatedRasterLayer collectionId={props.collectionId} fallback={steps} />;
  }
  if (series) return <TimeSeriesLayer collectionId={props.collectionId} fallback={<StaticCollectionLayer {...props} />} />;
  return <StaticCollectionLayer {...props} />;
}

/** CollectionLayer without the time series check: always the collection-level asset. */
export function StaticCollectionLayer({ collectionId, styleKey, opacity: opacityProp, filter: filterProp, join }: CollectionLayerProps): ReactElement | null {
  const own = useCollection(collectionId);
  const { styleKeys, opacity: opacities, filters, getCollection } = usePortolan();
  const t = useT();
  const opacity = opacityProp ?? opacities[collectionId];
  const filter = filterProp ?? filters[collectionId];
  // A catalog join (`regolith:join`) can colour another collection's tiles from this one's table.
  const catalogJoin = useMemo(() => (own ? joinFromCollection(own) : undefined), [own]);
  join ??= catalogJoin?.join;
  const collection = catalogJoin && catalogJoin.tilesFrom !== collectionId ? getCollection(catalogJoin.tilesFrom) : own;
  const path = useMemo(() => (collection ? renderPath(collection) : null), [collection]);
  // A raster with no projection in the catalog is drawn as Web Mercator, unless its own header says otherwise.
  const projectionMissing = useProjectionMissing(unlistedRaster(path));
  const problem = !own
    ? null
    : !collection
      ? t("render.joinMissing", { id: catalogJoin?.tilesFrom ?? "" })
      : path?.kind === "none"
        ? path.code
          ? t(path.code, path.values)
          : path.reason
        : projectionMissing
          ? t("render.projectionMissing")
          : null;
  useReportProblem(collectionId, problem);

  if (!collection || !path || path.kind === "none" || projectionMissing) return null;
  const key = styleKey ?? (collection === own ? styleKeys[collectionId] : undefined);
  const style = chooseStyle(collection, key);

  switch (path.kind) {
    case "pmtiles":
      return (
        <PMTilesLayer
          key={style?.href}
          url={path.asset.href}
          styleUrl={style?.href}
          collectionId={collectionId}
          opacity={opacity}
          filter={filter}
          join={join}
        />
      );
    case "geoparquet":
      return <GeoParquetLayer key={style?.href} url={path.asset.href} styleUrl={style?.href} collectionId={collectionId} opacity={opacity} filter={filter} />;
    case "cog":
      return <StaticCOG url={path.asset.href} collectionId={collectionId} opacity={opacity} base={rasterRamp(path.asset)} crs={path.crs} />;
    case "items":
      // Only reached for a single item (CollectionLayer sends two or more to TimeSeriesLayer): draw it as one step.
      return <TimeSeriesLayer collectionId={collectionId} drawSingle />;
    case "join":
      // Not reached: a joined table draws through the target collection's tiles above.
      return null;
  }
}

export interface CatalogLayersProps {
  /** Override which collections to draw; defaults to the provider's visible list. */
  collectionIds?: string[];
}

/** Draws every visible collection in the provider. */
export function CatalogLayers({ collectionIds }: CatalogLayersProps) {
  const { visible, map, renderedLayers, setProblem, time } = usePortolan();
  const t = useT();
  const ids = collectionIds ?? visible;

  // Keep the map's draw order in step with the list: later ids draw on top, all under the basemap's labels.
  useEffect(() => {
    if (!map) return;
    const before = firstBasemapSymbol(map);
    for (const id of ids) {
      for (const layer of renderedLayers[id] ?? []) {
        if (map.getLayer(layer.id)) map.moveLayer(layer.id, before);
      }
    }
  }, [map, ids, renderedLayers]);

  return (
    <>
      {ids.map((id) => (
        // One layer's error (bad data at some time step, say) hides that layer and notes why; it never blanks the app.
        // It tries again when the time changes.
        <ErrorBoundary key={id} resetKey={time} onError={(e) => setProblem(id, t("layer.drawFailed", { message: e.message }))}>
          <CollectionLayer collectionId={id} />
        </ErrorBoundary>
      ))}
    </>
  );
}
