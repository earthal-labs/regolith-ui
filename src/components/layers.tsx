import type { FilterSpecification, LayerSpecification, SourceSpecification, StyleSpecification } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { readGeoParquetCached } from "../catalog/geoparquet";
import { renderPath } from "../catalog/render";
import { fallbackVectorLayers, LAYER_META_KEY, namespaceFor, prepareStyle } from "../catalog/style";
import type { PortolanCollection } from "../catalog/types";
import { useCollection, usePortolan } from "../context/PortolanContext";
import { getPMTiles } from "../protocols";
import { useJson } from "./useJson";
import { firstBasemapSymbol, useMapLayers, type LayerSet } from "./useMapLayers";

interface CommonLayerProps {
  /** Collection this layer belongs to; used for ids, legend and feature info. Defaults to the URL. */
  collectionId?: string;
  /** 0 to 1. */
  opacity?: number;
  /** MapLibre filter expression, combined with the style's own filters. */
  filter?: FilterSpecification;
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
}

/** Vector tiles from a PMTiles archive, drawn with the collection's MapLibre style or a plain fallback. */
export function PMTilesLayer({ url, styleUrl, collectionId = url, opacity, filter }: PMTilesLayerProps) {
  const style = useJson<StyleSpecification>(styleUrl);
  const [vectorLayers, setVectorLayers] = useState<string[] | null>(null);
  const [problem, setLocalProblem] = useState<string | null>(null);

  useEffect(() => {
    if (styleUrl) return;
    let live = true;
    getPMTiles(url)
      .getMetadata()
      .then((meta) => {
        const ids = ((meta as { vector_layers?: { id: string }[] }).vector_layers ?? []).map((l) => l.id);
        if (live) setVectorLayers(ids);
      })
      .catch((e: unknown) => live && setLocalProblem(`Could not read ${url}: ${String(e)}`));
    return () => {
      live = false;
    };
  }, [url, styleUrl]);

  const set = useMemo<LayerSet | null>(() => {
    if (styleUrl) {
      return style.data ? prepareStyle(style.data, styleUrl, collectionId) : null;
    }
    if (!vectorLayers) return null;
    const sourceId = `${namespaceFor(collectionId)}/pmtiles`;
    return {
      sources: { [sourceId]: { type: "vector", url: `pmtiles://${url}` } },
      layers: fallbackVectorLayers(sourceId, vectorLayers, collectionId),
    };
  }, [styleUrl, style.data, vectorLayers, url, collectionId]);

  useReportProblem(collectionId, style.error ? style.error.message : problem);
  useMapLayers(collectionId, set, opacity, filter);
  return null;
}

export interface COGLayerProps extends CommonLayerProps {
  /** URL of a Cloud Optimized GeoTIFF in Web Mercator (EPSG:3857). */
  url: string;
}

/** A Cloud Optimized GeoTIFF, drawn in the browser with its own colours or colour table. */
export function COGLayer({ url, collectionId = url, opacity }: COGLayerProps) {
  const set = useMemo<LayerSet>(() => {
    const ns = namespaceFor(collectionId);
    return {
      sources: { [`${ns}/cog`]: { type: "raster", url: `cog://${url}`, tileSize: 256 } as SourceSpecification },
      layers: [
        { id: `${ns}/cog`, type: "raster", source: `${ns}/cog`, metadata: { [LAYER_META_KEY]: collectionId } } as LayerSpecification,
      ],
    };
  }, [url, collectionId]);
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

  useEffect(() => {
    let live = true;
    setData(null);
    readGeoParquetCached(url)
      .then((fc) => live && setData(fc))
      .catch((e: unknown) => live && setLocalProblem(`Could not read ${url}: ${e instanceof Error ? e.message : String(e)}`));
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
  useMapLayers(collectionId, set, opacity, filter);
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
}

/** The chosen style, else the default (styles are sorted default first). */
function chooseStyle(collection: PortolanCollection, key: string | undefined) {
  return (key ? collection.styles.find((s) => s.key === key) : undefined) ?? collection.styles[0];
}

/**
 * Draws one collection the way the Portolan spec says: its `visual` asset if it has one, otherwise its source data,
 * with its default (or chosen) style.
 */
export function CollectionLayer({ collectionId, styleKey, opacity: opacityProp, filter: filterProp }: CollectionLayerProps) {
  const collection = useCollection(collectionId);
  const { styleKeys, opacity: opacities, filters } = usePortolan();
  const opacity = opacityProp ?? opacities[collectionId];
  const filter = filterProp ?? filters[collectionId];
  const path = useMemo(() => (collection ? renderPath(collection) : null), [collection]);
  useReportProblem(collectionId, path?.kind === "none" ? path.reason : null);

  if (!collection || !path || path.kind === "none") return null;
  const key = styleKey ?? styleKeys[collectionId];
  const style = chooseStyle(collection, key);

  switch (path.kind) {
    case "pmtiles":
      return <PMTilesLayer key={style?.href} url={path.asset.href} styleUrl={style?.href} collectionId={collectionId} opacity={opacity} filter={filter} />;
    case "geoparquet":
      return <GeoParquetLayer key={style?.href} url={path.asset.href} styleUrl={style?.href} collectionId={collectionId} opacity={opacity} filter={filter} />;
    case "cog":
      return <COGLayer url={path.asset.href} collectionId={collectionId} opacity={opacity} />;
  }
}

export interface CatalogLayersProps {
  /** Override which collections to draw; defaults to the provider's visible list. */
  collectionIds?: string[];
}

/** Draws every visible collection in the provider. */
export function CatalogLayers({ collectionIds }: CatalogLayersProps) {
  const { visible, map, renderedLayers } = usePortolan();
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
        <CollectionLayer key={id} collectionId={id} />
      ))}
    </>
  );
}

