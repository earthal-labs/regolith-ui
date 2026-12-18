import { PanelBox } from "../layout/Panel";
import { Download } from "lucide-react";
import { useMemo, type ElementType } from "react";
import { bboxIntersects, downloadableAssets, formatBytes, formatLabel } from "../catalog/render";
import { itemsAt } from "../catalog/time";
import type { PortolanAsset, PortolanCollection } from "../catalog/types";
import { useItems, usePortolan } from "../context/PortolanContext";
import { safeHref } from "../catalog/url";
import { EmptyState } from "../ui/Skeleton";
import { useT } from "../i18n/I18n";

export interface DownloadPanelProps {
  /** Which collections: the visible ones (default), every one, or a list of ids. */
  collectionIds?: "visible" | "all" | string[];
  /** Only list collections (and items) that overlap the map view. Default true. */
  inView?: boolean;
  /** Also list the files of a collection's items that are in view (and at the current time). Default true. */
  includeItems?: boolean;
  /** Most items listed per collection. Default 25. */
  maxItems?: number;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

function AssetList({ assets, collection }: { assets: PortolanAsset[]; collection?: PortolanCollection }) {
  return (
    <ul className="rgl-downloads__assets">
      {assets.map((a) => (
        <li key={a.href}>
          <a href={safeHref(a.href)} download className="rgl-downloads__link">
            {a.title ?? a.key}
          </a>
          <span className="rgl-downloads__meta">{[formatLabel(a, collection), formatBytes(a.size)].filter(Boolean).join(" · ")}</span>
        </li>
      ))}
    </ul>
  );
}

function ItemFiles({ collection, inView, maxItems }: { collection: PortolanCollection; inView: boolean; maxItems: number }) {
  const { viewBBox, time } = usePortolan();
  const t = useT();
  const { items, loading } = useItems(collection.itemLinks.length ? collection.id : undefined);
  const shown = useMemo(
    () => itemsAt(items, time).filter((item) => !inView || !viewBBox || !item.bbox || bboxIntersects(item.bbox, viewBBox)),
    [items, time, inView, viewBBox],
  );
  if (collection.itemLinks.length === 0) return null;
  if (loading) return <p className="rgl-muted">{t("downloads.loadingItems")}</p>;
  if (shown.length === 0) return <p className="rgl-muted">{t("downloads.noItems")}</p>;
  return (
    <details className="rgl-downloads__items">
      <summary>{t(inView ? "downloads.itemsInView" : "kindLine.items", { n: shown.length })}</summary>
      <ul>
        {shown.slice(0, maxItems).map((item) => (
          <li key={item.url}>
            <span className="rgl-downloads__item-title">{item.title ?? item.id}</span>
            <AssetList assets={downloadableAssets(item)} />
          </li>
        ))}
      </ul>
      {shown.length > maxItems ? <p className="rgl-muted">{t("downloads.more", { n: shown.length - maxItems })}</p> : null}
    </details>
  );
}

/** Lists the files behind what's on the map: GeoParquet, PMTiles, COG and source files, with format and size. */
export function DownloadPanel({
  collectionIds: which = "visible",
  inView = true,
  includeItems = true,
  maxItems = 25,
  headingLevel = 3,
  className,
}: DownloadPanelProps) {
  const { collections, visible, getCollection, viewBBox } = usePortolan();
  const t = useT();
  const Heading = `h${headingLevel}` as ElementType;

  const list = useMemo(() => {
    const chosen = which === "all" ? collections : (which === "visible" ? visible : which).map(getCollection).filter((c): c is PortolanCollection => !!c);
    return chosen.filter((c) => !inView || !viewBBox || !c.bbox || bboxIntersects(c.bbox, viewBBox));
  }, [which, collections, visible, getCollection, inView, viewBBox]);

  return (
    <PanelBox className={["rgl-downloads", className].filter(Boolean).join(" ")}>
      {list.length === 0 ? (
        <EmptyState
          compact
          icon={<Download size={22} />}
          heading={which === "visible" ? t("downloads.none") : t("downloads.nothingInView")}
          headingLevel={Math.min(headingLevel, 4) as 2 | 3 | 4}
        />
      ) : (
        list.map((c) => (
          <section key={c.id} className="rgl-downloads__block">
            <Heading className="rgl-downloads__title">{c.title}</Heading>
            {c.license ? <p className="rgl-muted">{t("downloads.licence", { licence: c.license })}</p> : null}
            <AssetList assets={downloadableAssets(c)} collection={c} />
            {includeItems ? <ItemFiles collection={c} inView={inView} maxItems={maxItems} /> : null}
          </section>
        ))
      )}
    </PanelBox>
  );
}
