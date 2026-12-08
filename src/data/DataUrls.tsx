import type { ElementType } from "react";
import { downloadableAssets, formatLabel, isCOG, isGeoParquet, isPMTiles } from "../catalog/render";
import type { PortolanAsset } from "../catalog/types";
import { useCollection } from "../context/PortolanContext";
import { CopyField } from "../ui/CopyField";

export interface DataUrlsProps {
  collectionId: string;
  headingLevel?: 2 | 3 | 4 | 5;
  /** Show the "how to add it" notes for desktop GIS. Default true. */
  showHowTo?: boolean;
  className?: string;
}

function howTo(a: PortolanAsset): string | undefined {
  if (isGeoParquet(a)) return "QGIS: Layer › Add Layer › Add Vector Layer, choose Protocol: HTTP(S), and paste the URL.";
  if (isCOG(a)) return "QGIS: Layer › Add Layer › Add Raster Layer, choose Protocol: HTTP(S), and paste the URL.";
  if (isPMTiles(a)) return "QGIS: add a new Vector Tiles connection and paste the URL.";
  return undefined;
}

/** "GeoParquet URL", or the asset's own title when two files share a format. */
function urlLabel(a: PortolanAsset, all: PortolanAsset[]): string {
  const format = formatLabel(a);
  const shared = all.filter((b) => formatLabel(b) === format).length > 1;
  return shared ? `${a.title ?? a.key} (${format})` : `${format} URL`;
}

/**
 * The URLs to plug a collection into desktop GIS and code: the STAC collection (for STAC-aware tools such as
 * QGIS and ArcGIS Pro STAC connections) and the direct URL of each data file. No server needed: they are the
 * catalog's own files.
 */
export function DataUrls({ collectionId, headingLevel = 3, showHowTo = true, className }: DataUrlsProps) {
  const c = useCollection(collectionId);
  const Heading = `h${headingLevel}` as ElementType;
  if (!c) return null;
  const files = downloadableAssets(c).filter((a) => a.roles.includes("data") || a.roles.includes("visual"));
  return (
    <section className={["rgl-urls", className].filter(Boolean).join(" ")} aria-labelledby={`${c.id}-urls`}>
      <Heading id={`${c.id}-urls`} className="rgl-urls__title">
        Use in your GIS
      </Heading>
      <CopyField label="STAC collection URL" value={c.url} />
      {showHowTo ? <p className="rgl-urls__hint">Add it as a STAC connection in QGIS or ArcGIS Pro, or open it with any STAC client.</p> : null}
      {files.map((a) => (
        <div key={a.key}>
          <CopyField label={urlLabel(a, files)} value={a.href} />
          {showHowTo && howTo(a) ? <p className="rgl-urls__hint">{howTo(a)}</p> : null}
        </div>
      ))}
    </section>
  );
}
