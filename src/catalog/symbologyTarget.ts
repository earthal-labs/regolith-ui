import type { RasterRamp } from "./colormap";

/** A field a vector layer can be symbolized by. */
export interface SymbologyField {
  name: string;
  /** Column title from the catalog, shown instead of the name. */
  title?: string;
  type: "number" | "string";
  unit?: string;
  /** A column joined from a table (`regolith:join`), read from feature state rather than the tiles. */
  joined?: boolean;
}

export type VectorGeometry = "polygon" | "line" | "point";

/**
 * What a drawn layer offers the Symbology panel. Layers set it in the provider while they are on the map, so the panel
 * only offers what that layer can really draw.
 */
export type SymbologyTarget =
  | {
      kind: "vector";
      geometry: VectorGeometry[];
      fields: SymbologyField[];
      /**
       * The field's values to classify. `scope` says where they came from, for the panel to say so: "all" (every
       * feature, or every row of a joined table over all times) or "view" (features in the tiles loaded so far).
       */
      values: (field: string) => Promise<{ values: unknown[]; scope: "all" | "view" }>;
    }
  | {
      kind: "raster";
      /** The catalog's ramp: range, nodata, scale and unit. */
      ramp: RasterRamp;
      /** A sample of pixel values (the current step for a time series), for stretches and class breaks. */
      values: () => Promise<number[]>;
    }
  | {
      kind: "wind";
      /** The ramp of the coloured field or speed streaks. */
      ramp: RasterRamp;
      /** Whether the collection draws a coloured field under the streaks. */
      field: boolean;
    };
