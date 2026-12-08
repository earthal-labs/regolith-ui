import { useState, type ReactNode } from "react";

export interface ThumbnailProps {
  /** Image URL. With none, or when it fails to load, the fallback shows instead. */
  src?: string | null;
  className?: string;
  /** Alternative text. Defaults to "" (decorative), since thumbnails sit next to a title. */
  alt?: string;
  /** What to show without an image. Defaults to an empty, styled placeholder. Pass null to show nothing. */
  fallback?: ReactNode;
  loading?: "lazy" | "eager";
}

/** An image that falls back to a placeholder when there is no URL or the image fails to load, so a missing thumbnail never shows as a broken image. */
export function Thumbnail({ src, className, alt = "", fallback, loading }: ThumbnailProps) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    if (fallback !== undefined) return <>{fallback}</>;
    return <span className={className} aria-hidden="true" />;
  }
  return <img className={className} src={src} alt={alt} loading={loading} onError={() => setFailed(src)} />;
}
