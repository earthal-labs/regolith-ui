import { useEffect, useRef, useState } from "react";
import { autoThumbnail } from "../catalog/thumbnails";
import type { PortolanCollection } from "../catalog/types";
import { usePortolan } from "../context/PortolanContext";
import { Thumbnail } from "./Thumbnail";

export interface CollectionThumbnailProps {
  collection: PortolanCollection;
  className?: string;
  loading?: "lazy" | "eager";
  /** Draw a thumbnail from the data when the catalog gives none. Default true. */
  auto?: boolean;
}

/**
 * A collection's thumbnail asset, or, when it has none, one drawn from its data once it scrolls into view (see
 * `autoThumbnail`). Falls back to an empty placeholder while drawing or when nothing can be drawn.
 */
export function CollectionThumbnail({ collection, className, loading, auto = true }: CollectionThumbnailProps) {
  const { getCollection, getItems, fetch } = usePortolan();
  const [generated, setGenerated] = useState<string | null>(null);
  const [seen, setSeen] = useState(false);
  const placeholder = useRef<HTMLSpanElement>(null);
  const wanted = auto && !collection.thumbnail;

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
    void autoThumbnail(collection, { getCollection, getItems, fetch }).then((url) => live && setGenerated(url));
    return () => {
      live = false;
    };
  }, [wanted, seen, collection, getCollection, getItems, fetch]);

  return (
    <Thumbnail
      className={className}
      src={collection.thumbnail ?? generated}
      loading={loading}
      fallback={<span ref={placeholder} className={className} aria-hidden="true" />}
    />
  );
}
