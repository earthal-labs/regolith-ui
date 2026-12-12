import { useEffect, useRef, useState } from "react";
import { autoThumbnail, peekThumbnail } from "../catalog/thumbnails";
import type { PortolanCollection } from "../catalog/types";
import { webMapOf } from "../catalog/webmap";
import { usePortolan } from "../context/PortolanContext";
import { Thumbnail } from "./Thumbnail";

export interface CollectionThumbnailProps {
  /** The collection to picture: its thumbnail asset, or one drawn from its data (see `auto`). */
  collection: PortolanCollection;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** Browser image loading: "lazy" for long lists. Default: the browser's. */
  loading?: "lazy" | "eager";
  /** Draw a thumbnail from the data when the catalog gives none. Default true. */
  auto?: boolean;
}

/**
 * A collection's thumbnail asset, or, when it has none, one drawn from its data once it scrolls into view (see
 * `autoThumbnail`). Falls back to an empty placeholder while drawing or when nothing can be drawn.
 */
export function CollectionThumbnail({ collection: given, className, loading, auto = true }: CollectionThumbnailProps) {
  const { getCollection, getItems, fetch } = usePortolan();
  // A web map has no data of its own: it looks like its top layer that is on at start.
  const top = webMapOf(given)
    ?.map.layers.filter((l) => l.visible !== false)
    .map((l) => getCollection(l.collection))
    .filter((c): c is PortolanCollection => !!c)
    .pop();
  const collection = given.thumbnail || !top ? given : top;
  const wanted = auto && !collection.thumbnail;
  // A finished render is read synchronously, so a card that mounts again (a panel reopened, a list re-sorted) paints
  // its image in the first frame instead of flashing the placeholder while the cached promise settles.
  const cached = wanted ? peekThumbnail(collection) : undefined;
  const [generated, setGenerated] = useState<string | null>(cached ?? null);
  const [seen, setSeen] = useState(cached !== undefined);
  const placeholder = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = placeholder.current;
    if (!wanted || seen || !el) return;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setSeen(true);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [wanted, seen]);

  useEffect(() => {
    if (!wanted || !seen) return;
    let live = true;
    // Keep the image already shown; only a different result replaces it.
    void autoThumbnail(collection, { getCollection, getItems, fetch }).then((url) => live && setGenerated((old) => (old === url ? old : url)));
    return () => {
      live = false;
    };
  }, [wanted, seen, collection, getCollection, getItems, fetch]);

  return (
    <Thumbnail
      className={className}
      src={collection.thumbnail ?? generated ?? cached}
      animatedSrc={collection.animatedThumbnail}
      loading={loading}
      fallback={<span ref={placeholder} className={className} aria-hidden="true" />}
    />
  );
}
