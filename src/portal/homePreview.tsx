import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePortolan } from "../context/PortolanContext";
import { useSiteBrand } from "./brand";
import { brandImageOk } from "./brandCore";
import { HomePage } from "./home";
import type { HomeContent } from "./types";
import { useI18n, useT } from "../i18n/I18n";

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
 *
 * The page is drawn inside a frame the size of a laptop screen, so its layout follows that screen's width and height,
 * not the editor's window: on a phone the preview still shows the page as a laptop sees it.
 */
export function HomePreview({ home, defaults }: HomePreviewProps): ReactElement {
  const t = useT();
  const { catalog } = usePortolan();
  const { brand } = useSiteBrand();
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = outer.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => e && setScale(Math.min(1, e.contentRect.width / PAGE_W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const name = brand.name || catalog?.title || t("site.catalog");
  return (
    <figure className="rgl-homepreview">
      <div ref={outer} className="rgl-homepreview__frame" style={{ blockSize: Math.round(PAGE_H * scale) }}>
        <PreviewFrame width={PAGE_W} height={PAGE_H} scale={scale}>
          <div className="rgl-homepreview__doc">
            <div className="rgl-homepreview__bar">
              {brandImageOk(brand.logo) ? <img className="rgl-portalbar__logoimg" src={brand.logo} alt="" /> : null}
              <span className="rgl-homepreview__name">{name}</span>
              <span className="rgl-homepreview__tab">{t("catalog.datasets")}</span>
            </div>
            <HomePage content={home} defaults={defaults} onSearch={() => {}} datasetsHref="#" className="rgl-homepreview__home" />
          </div>
        </PreviewFrame>
      </div>
      <figcaption className="rgl-muted">{t("portal.homePreview.previewAtLaptopSize")}</figcaption>
    </figure>
  );
}

/**
 * A same-page frame that draws its children with this page's styles at a fixed size, so the stylesheet's screen-width
 * rules see the frame's width. Styles added to this page later (a bundler's, the site's accent) follow it in.
 */
function PreviewFrame({ width, height, scale, children }: { width: number; height: number; scale: number; children: ReactNode }): ReactElement {
  const { t, locale, dir } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  // The frame is its own document: it needs the page's language and reading direction said again.
  useEffect(() => {
    const root = body?.ownerDocument.documentElement;
    if (!root) return;
    root.lang = locale;
    root.dir = dir;
  }, [body, locale, dir]);
  useEffect(() => {
    const el = frame.current;
    const doc = el?.contentDocument;
    if (!el || !doc) return;
    doc.open();
    doc.write("<!doctype html><html><head></head><body></body></html>");
    doc.close();
    const copyStyles = () => {
      doc.head.replaceChildren(...[...document.querySelectorAll('style, link[rel="stylesheet"]')].map((n) => n.cloneNode(true)));
      const root = document.documentElement;
      doc.documentElement.className = root.className;
      doc.documentElement.setAttribute("style", root.getAttribute("style") ?? "");
      doc.body.className = document.body.className;
    };
    copyStyles();
    doc.body.style.margin = "0";
    setBody(doc.body);
    // The site's accent arrives as a style on <html>; bundlers add <style> tags as code loads.
    const mo = new MutationObserver(copyStyles);
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    return () => mo.disconnect();
  }, []);
  return (
    <>
      <iframe
        ref={frame}
        className="rgl-homepreview__page"
        title={t("portal.site.homePagePreview")}
        aria-hidden="true"
        tabIndex={-1}
        // @ts-expect-error React 18's types don't know inert; the attribute keeps everything inside out of reach.
        inert=""
        style={{ inlineSize: width, blockSize: height, transform: `scale(${scale})`, border: 0 }}
      />
      {body ? createPortal(children, body) : null}
    </>
  );
}
