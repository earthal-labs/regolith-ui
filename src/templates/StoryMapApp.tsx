import { useCallback, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import type { BBox } from "../catalog/types";
import { CatalogLayers } from "../components/layers";
import { MapLegend } from "../components/Legend";
import { Map } from "../components/Map";
import { MapProblems } from "../components/MapProblems";
import { usePortolan } from "../context/PortolanContext";
import { prefersReducedMotion } from "../ui/media";
import { AppHeader, AppProviders, type AppBaseProps } from "./AppFrame";
import { Button } from "../ui/Button";
import { useT } from "../i18n/I18n";

/** One step of a story: text on the side, and the map view, layers and time it shows. */
export interface StoryChapter {
  /** Unique within the story. */
  id: string;
  title: string;
  /** The chapter's text. A string is split into paragraphs at blank lines; anything else renders as given. */
  body?: ReactNode;
  /** Collections drawn while this chapter is active, bottom first. Leave out to keep the previous chapter's. */
  layers?: string[];
  /** Fit the map to these bounds (wins over center and zoom). */
  bounds?: BBox;
  center?: [number, number];
  zoom?: number;
  bearing?: number;
  pitch?: number;
  /** Time (ISO) the chapter shows, for time-stepped layers. */
  time?: string;
  /** A picture under the text. */
  image?: { src: string; alt: string; caption?: ReactNode };
}

export interface StoryMapAppProps extends AppBaseProps {
  /** The chapters in reading order, each with its text and the map view, layers and time it sets. */
  chapters: StoryChapter[];
  /** Text above the first chapter. */
  intro?: ReactNode;
  /** Legend on the map (default true; hidden on phones, where the map is small). */
  legend?: boolean;
  /** Text after the last chapter, such as sources and credits. */
  outro?: ReactNode;
}

/** How far down the text column (0 to 1) a chapter's top must pass to become the active one. */
export const STORY_TRIGGER = 0.4;

/**
 * The chapter that should be active: the last one whose top has passed the trigger line. Before the first chapter
 * reaches it, the first is active, so the map never sits on an empty view.
 */
export function activeChapterIndex(tops: number[], viewportHeight: number, trigger = STORY_TRIGGER): number {
  const line = viewportHeight * trigger;
  let active = 0;
  tops.forEach((top, i) => {
    if (top <= line) active = i;
  });
  return active;
}

function Body({ body }: { body: ReactNode }) {
  if (typeof body !== "string") return <>{body}</>;
  return (
    <>
      {body
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </>
  );
}

/** Moves the map, layers and time to the active chapter. */
function useChapterEffect(chapter: StoryChapter | undefined) {
  const { map, setVisibleOrder, setTime } = usePortolan();
  useEffect(() => {
    if (!chapter) return;
    if (chapter.layers) setVisibleOrder(chapter.layers);
    if (chapter.time) setTime(chapter.time);
  }, [chapter, setVisibleOrder, setTime]);
  useEffect(() => {
    if (!map || !chapter) return;
    const animate = !prefersReducedMotion();
    if (chapter.bounds) {
      map.fitBounds(chapter.bounds as [number, number, number, number], {
        padding: 24,
        bearing: chapter.bearing ?? 0,
        pitch: chapter.pitch ?? 0,
        animate,
        duration: animate ? 1600 : 0,
      });
    } else if (chapter.center || chapter.zoom !== undefined) {
      const view = {
        center: chapter.center ?? map.getCenter(),
        zoom: chapter.zoom ?? map.getZoom(),
        bearing: chapter.bearing ?? 0,
        pitch: chapter.pitch ?? 0,
      };
      if (animate) map.flyTo({ ...view, duration: 1600, essential: false });
      else map.jumpTo(view);
    }
  }, [map, chapter]);
}

function Story({ chapters, intro, outro, legend }: Pick<StoryMapAppProps, "chapters" | "intro" | "outro" | "legend">) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const baseId = useId();
  useChapterEffect(chapters[active]);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    // Not laid out (hidden, or no layout engine): keep the current chapter.
    if (box.height === 0) return;
    const tops = chapters.map((_, i) => (sections.current[i]?.getBoundingClientRect().top ?? Infinity) - box.top);
    setActive(activeChapterIndex(tops, box.height));
  }, [chapters]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [measure]);

  const goTo = (i: number) => {
    const target = sections.current[i];
    if (!target) return;
    target.scrollIntoView?.({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
    setActive(i);
  };

  const first = chapters[0];
  return (
    <div className="rgl-story__body">
      <div className="rgl-story__map">
        <Map label={t("app.storyMap")} bounds={first?.bounds} center={first?.center} zoom={first?.zoom}>
          <CatalogLayers />
          <MapProblems />
          {legend ? <MapLegend /> : null}
        </Map>
      </div>
      {/* Focusable so the keyboard can scroll it; each chapter also has a button to the next. */}
      <div className="rgl-story__text" ref={scroller} tabIndex={0} role="region" aria-label={t("app.story")}>
        {intro ? <div className="rgl-story__intro">{typeof intro === "string" ? <Body body={intro} /> : intro}</div> : null}
        {chapters.length === 0 ? <p className="rgl-muted">{t("app.thisStoryHasNo")}</p> : null}
        {chapters.map((c, i) => {
          const headingId = `${baseId}-${c.id}`;
          const next = chapters[i + 1];
          return (
            <section
              key={c.id}
              ref={(el) => {
                sections.current[i] = el;
              }}
              tabIndex={-1}
              aria-labelledby={headingId}
              aria-current={i === active ? "step" : undefined}
              className={["rgl-story__chapter", i === active ? "is-active" : ""].filter(Boolean).join(" ")}
            >
              <p className="rgl-story__count">{t("app.storyChapter", { n: i + 1, total: chapters.length })}</p>
              <h2 id={headingId}>{c.title}</h2>
              {c.body ? (
                <div className="rgl-story__prose">
                  <Body body={c.body} />
                </div>
              ) : null}
              {c.image ? (
                <figure className="rgl-story__figure">
                  <img src={c.image.src} alt={c.image.alt} loading="lazy" />
                  {c.image.caption ? <figcaption>{c.image.caption}</figcaption> : null}
                </figure>
              ) : null}
              {next ? (
                <Button variant="quiet" className="rgl-story__next" onClick={() => goTo(i + 1)}>
                  {t("app.storyNext", { title: next.title })}
                </Button>
              ) : null}
            </section>
          );
        })}
        {outro ? <div className="rgl-story__outro">{typeof outro === "string" ? <Body body={outro} /> : outro}</div> : null}
        <div className="rgl-story__end" aria-hidden="true" />
      </div>
    </div>
  );
}

/**
 * A story map: chapters of text beside the map, and scrolling to a chapter moves the map to its view, layers and time.
 * Text on the left and the map on the right on wide screens; the map on top and the text below on phones.
 * The pattern for explaining a dataset or a finding to the public.
 */
export function StoryMapApp({ chapters, intro, outro, legend = true, title, subtitle, logo, ...data }: StoryMapAppProps): ReactElement {
  return (
    <AppProviders {...data} initialVisible={chapters[0]?.layers}>
      <div className="rgl-story">
        <header className="rgl-story__header">
          <AppHeader title={title} subtitle={subtitle} logo={logo} />
        </header>
        <Story chapters={chapters} intro={intro} outro={outro} legend={legend} />
      </div>
    </AppProviders>
  );
}
