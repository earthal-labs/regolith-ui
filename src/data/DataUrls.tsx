import { Check, Copy } from "lucide-react";
import type { ElementType } from "react";
import { downloadableAssets, formatLabel } from "../catalog/render";
import type { PortolanAsset, PortolanCollection } from "../catalog/types";
import { useCollection } from "../context/PortolanContext";
import { Tooltip } from "../ui/Tooltip";
import { useCopy } from "../ui/useCopy";

export interface DataUrlsProps {
  collectionId: string;
  headingLevel?: 2 | 3 | 4 | 5;
  /** Heading text. Default "Use in your GIS". */
  heading?: string;
  className?: string;
}

/** "GeoParquet" (or "Parquet" for a table), or the asset's own title when two files share a format. */
function fileName(a: PortolanAsset, all: PortolanAsset[], collection: PortolanCollection): string {
  const format = formatLabel(a, collection);
  return all.filter((b) => formatLabel(b, collection) === format).length > 1 ? `${a.title ?? a.key} (${format})` : format;
}

/** One "name + copy icon" row of a "Use in your GIS"-style list (inside `ul.rgl-urls__list`). */
export function CopyRow({ name, url }: { name: string; url: string }) {
  const { copy: copyText, copied } = useCopy();
  const copy = () => copyText(url, `${name} URL`);
  return (
    <li className="rgl-urls__row">
      <span className="rgl-urls__name" title={url}>
        {name}
      </span>
      <Tooltip text={copied ? "Copied" : "Copy URL"} placement="top">
        <button
          type="button"
          className={`rgl-icon-button rgl-urls__copy${copied ? " rgl-button--done" : ""}`}
          onClick={copy}
          aria-label={`Copy URL for ${name}`}
        >
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        </button>
      </Tooltip>
      <span role="status" className="rgl-visually-hidden">
        {copied ? `${name} URL copied` : ""}
      </span>
    </li>
  );
}

/** An asset's object-storage address from its STAC `alternate` entries (an s3:// or gs:// URL), when the catalog gives one. */
export function bucketHref(a: PortolanAsset): string | undefined {
  const alt = (a.raw as { alternate?: unknown }).alternate;
  if (!alt || typeof alt !== "object") return undefined;
  for (const v of Object.values(alt as Record<string, { href?: unknown }>)) {
    if (typeof v?.href === "string" && /^(s3|gs|az|abfs):\/\/[^\s]+$/i.test(v.href)) return v.href;
  }
  return undefined;
}

/**
 * The URLs to plug a collection into desktop GIS and code: the STAC collection (for STAC connections in
 * desktop GIS), each data file, its bucket address when the catalog gives one, and the original file it was converted
 * from (Portolan's `source` role). No server needed: they are the catalog's own files.
 */
export function DataUrls({ collectionId, headingLevel = 3, heading = "Use in your GIS", className }: DataUrlsProps) {
  const c = useCollection(collectionId);
  const Heading = `h${headingLevel}` as ElementType;
  if (!c) return null;
  const files = downloadableAssets(c).filter((a) => a.roles.includes("data") || a.roles.includes("visual"));
  const sources = c.assets.filter((a) => a.roles.includes("source") && !a.roles.includes("data"));
  return (
    <section className={["rgl-urls", className].filter(Boolean).join(" ")}>
      <Heading className="rgl-item__subtitle">{heading}</Heading>
      <ul className="rgl-urls__list">
        <CopyRow name="STAC collection" url={c.url} />
        {files.map((a) => {
          const name = fileName(a, files, c);
          const bucket = bucketHref(a);
          return [
            <CopyRow key={a.key} name={name} url={a.href} />,
            bucket ? <CopyRow key={`${a.key}-bucket`} name={`${name} in the bucket`} url={bucket} /> : null,
          ];
        })}
        {sources.map((a) => (
          <CopyRow key={a.key} name={sources.length > 1 ? `Original file (${a.title ?? a.key})` : "Original file"} url={a.href} />
        ))}
      </ul>
    </section>
  );
}
