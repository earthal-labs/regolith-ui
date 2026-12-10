import { useEffect, useRef, useState, type ReactElement } from "react";
import { usePortolan } from "../context/PortolanContext";
import { useSiteBrand } from "./brand";
import { brandImageOk } from "./brandCore";
import { HomePage } from "./home";
import type { HomeContent } from "./types";

/** The size the preview lays the page out at before shrinking it to fit: a laptop screen. */
const PAGE_W = 1280;
const PAGE_H = 760;

export interface HomePreviewProps {
  /** The draft design to show. */
  home: HomeContent;
  /** Shown when the draft has no headline. Default: the catalog's title. */
  defaults?: HomeContent;
}

/**
 * The Home page as it will look, drawn from a draft and shrunk to fit beside the editor's fields. It changes as the
 * fields change. It is a picture: nothing in it can be focused or clicked, and screen readers skip it.
 */
export function HomePreview({ home, defaults }: HomePreviewProps): ReactElement {
  const { catalog } = usePortolan();
  const { brand } = useSiteBrand();
  const outer = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = outer.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => e && setScale(Math.min(1, e.contentRect.width / PAGE_W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // React 18 has no `inert` prop; set the attribute so nothing in the picture takes focus.
  useEffect(() => page.current?.setAttribute("inert", ""), []);
  const name = brand.name || catalog?.title || "Catalog";
  return (
    <figure className="rgl-homepreview">
      <div ref={outer} className="rgl-homepreview__frame" style={{ blockSize: Math.round(PAGE_H * scale) }}>
        <div ref={page} className="rgl-homepreview__page" aria-hidden="true" style={{ inlineSize: PAGE_W, blockSize: PAGE_H, transform: `scale(${scale})` }}>
          <div className="rgl-homepreview__bar">
            {brandImageOk(brand.logo) ? <img className="rgl-portalbar__logoimg" src={brand.logo} alt="" /> : null}
            <span className="rgl-homepreview__name">{name}</span>
            <span className="rgl-homepreview__tab">Datasets</span>
          </div>
          <HomePage content={home} defaults={defaults} onSearch={() => {}} datasetsHref="#" className="rgl-homepreview__home" />
        </div>
      </div>
      <figcaption className="rgl-muted">Preview. It changes as you edit; everyone sees it once you save.</figcaption>
    </figure>
  );
}
