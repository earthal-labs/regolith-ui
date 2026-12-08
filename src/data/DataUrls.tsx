import { Check, Copy } from "lucide-react";
import { useState, type ElementType } from "react";
import { downloadableAssets, formatLabel } from "../catalog/render";
import type { PortolanAsset } from "../catalog/types";
import { useCollection } from "../context/PortolanContext";

export interface DataUrlsProps {
  collectionId: string;
  headingLevel?: 2 | 3 | 4 | 5;
  /** Heading text. Default "Use in your GIS". */
  heading?: string;
  /** Show the short "how to add it" notes for desktop GIS. Default true. */
  showHowTo?: boolean;
  className?: string;
}

/** "GeoParquet", or the asset's own title when two files share a format. */
function fileName(a: PortolanAsset, all: PortolanAsset[]): string {
  const format = formatLabel(a);
  return all.filter((b) => formatLabel(b) === format).length > 1 ? `${a.title ?? a.key} (${format})` : format;
}

function CopyRow({ name, url }: { name: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt?.(`${name} URL`, url);
    }
  };
  return (
    <li className="rgl-urls__row">
      <span className="rgl-urls__name" title={url}>
        {name}
      </span>
      <button type="button" className="rgl-button" onClick={copy} aria-label={`Copy URL for ${name}`}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        <span>Copy URL</span>
      </button>
      <span role="status" className="rgl-visually-hidden">
        {copied ? `${name} URL copied` : ""}
      </span>
    </li>
  );
}

/**
 * The URLs to plug a collection into desktop GIS and code: the STAC collection (for STAC connections in
 * QGIS and ArcGIS Pro) and each data file. No server needed: they are the catalog's own files.
 */
export function DataUrls({ collectionId, headingLevel = 3, heading = "Use in your GIS", showHowTo = true, className }: DataUrlsProps) {
  const c = useCollection(collectionId);
  const Heading = `h${headingLevel}` as ElementType;
  if (!c) return null;
  const files = downloadableAssets(c).filter((a) => a.roles.includes("data") || a.roles.includes("visual"));
  return (
    <section className={["rgl-urls", className].filter(Boolean).join(" ")}>
      <Heading className="rgl-item__subtitle">{heading}</Heading>
      <ul className="rgl-urls__list">
        <CopyRow name="STAC collection" url={c.url} />
        {files.map((a) => (
          <CopyRow key={a.key} name={fileName(a, files)} url={a.href} />
        ))}
      </ul>
      {showHowTo ? (
        <details className="rgl-urls__help">
          <summary>How to add it</summary>
          <ul>
            <li>STAC: add a STAC connection in QGIS or ArcGIS Pro and paste the STAC URL.</li>
            <li>GeoParquet or COG in QGIS: Add Vector (or Raster) Layer, choose HTTP(S), paste the URL.</li>
            <li>PMTiles in QGIS: add a Vector Tiles connection with the URL.</li>
          </ul>
        </details>
      ) : null}
    </section>
  );
}
