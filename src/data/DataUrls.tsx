import type { ElementType, ReactNode } from "react";
import { CopyButton } from "../ui/CopyButton";
import { downloadableAssets, formatLabel } from "../catalog/render";
import type { PortolanAsset, PortolanCollection } from "../catalog/types";
import { useCollection } from "../context/PortolanContext";
import { useT } from "../i18n/I18n";

export interface DataUrlsProps {
  /** The id of the catalog collection to use. */
  collectionId: string;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** Heading text. Default "Use in your GIS". */
  heading?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** "GeoParquet" (or "Parquet" for a table), or the asset's own title when two files share a format. */
function fileName(a: PortolanAsset, all: PortolanAsset[], collection: PortolanCollection): string {
  const format = formatLabel(a, collection);
  return all.filter((b) => formatLabel(b, collection) === format).length > 1 ? `${a.title ?? a.key} (${format})` : format;
}

/** One "name + copy icon" row of a `CopyList`. */
export function CopyRow({ name, url }: { name: string; url: string }) {
  const t = useT();
  return (
    <li className="rgl-urls__row">
      <span className="rgl-urls__name" title={url}>
        {name}
      </span>
      <CopyButton
        iconOnly
        tooltip={t("urls.copy")}
        className="rgl-urls__copy"
        value={url}
        what={t("urls.what", { name })}
        aria-label={t("urls.copyFor", { name })}
      />
    </li>
  );
}

export interface CopyListProps {
  /** The list's heading. */
  heading: string;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** `CopyRow`s. */
  children: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A titled list of addresses, each with a copy button: "Use in your GIS", a map's Share link. */
export function CopyList({ heading, headingLevel = 3, children, className }: CopyListProps) {
  const Heading = `h${headingLevel}` as ElementType;
  return (
    <section className={["rgl-urls", className].filter(Boolean).join(" ")}>
      <Heading className="rgl-item__subtitle">{heading}</Heading>
      <ul className="rgl-urls__list">{children}</ul>
    </section>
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
export function DataUrls({ collectionId, headingLevel = 3, heading: headingGiven, className }: DataUrlsProps) {
  const t = useT();
  const heading = headingGiven ?? t("urls.heading");
  const c = useCollection(collectionId);
  if (!c) return null;
  const files = downloadableAssets(c).filter((a) => a.roles.includes("data") || a.roles.includes("visual"));
  const sources = c.assets.filter((a) => a.roles.includes("source") && !a.roles.includes("data"));
  return (
    <CopyList heading={heading} headingLevel={headingLevel} className={className}>
      <CopyRow name={t("urls.stac")} url={c.url} />
      {files.map((a) => {
        const name = fileName(a, files, c);
        const bucket = bucketHref(a);
        return [
          <CopyRow key={a.key} name={name} url={a.href} />,
          bucket ? <CopyRow key={`${a.key}-bucket`} name={t("urls.bucket", { name })} url={bucket} /> : null,
        ];
      })}
      {sources.map((a) => (
        <CopyRow key={a.key} name={sources.length > 1 ? t("urls.originalNamed", { name: a.title ?? a.key }) : t("urls.original")} url={a.href} />
      ))}
    </CopyList>
  );
}
