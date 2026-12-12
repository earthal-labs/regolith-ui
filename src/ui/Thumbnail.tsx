import { useState, type ReactNode } from "react";

export interface ThumbnailProps {
  /** Image URL. With none, or when it fails to load, the fallback shows instead. */
  src?: string | null;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** Alternative text. Defaults to "" (decorative), since thumbnails sit next to a title. */
  alt?: string;
  /** What to show without an image. Defaults to an empty, styled placeholder. Pass null to show nothing. */
  fallback?: ReactNode;
  /** Browser image loading: "lazy" for long lists. Default: the browser's. */
  loading?: "lazy" | "eager";
  /** An animated version (GIF, animated WebP), shown instead of `src` unless the person prefers reduced motion. */
  animatedSrc?: string | null;
}

/** An image that falls back to a placeholder when there is no URL or the image fails to load, so a missing thumbnail never shows as a broken image. */
export function Thumbnail({ src, className, alt = "", fallback, loading, animatedSrc }: ThumbnailProps) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    if (fallback !== undefined) return <>{fallback}</>;
    return <span className={className} aria-hidden="true" />;
  }
  const img = <img className={className} src={src} alt={alt} loading={loading} onError={() => setFailed(src)} />;
  if (!animatedSrc || animatedSrc === src) return img;
  // The browser picks the animation only when motion is welcome; the still stays the fallback (and the error check).
  return (
    <picture className="rgl-thumbnail-picture">
      <source media="(prefers-reduced-motion: no-preference)" srcSet={animatedSrc} />
      {img}
    </picture>
  );
}
