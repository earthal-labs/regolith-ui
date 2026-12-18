import { Info, PanelLeft, Table2, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { IconButton } from "../ui/Button";
import { isNarrowScreen, NARROW_SCREEN, useMediaQuery } from "../ui/media";
import { PHONE_SHEET_EVENT } from "../ui/phoneSheet";
import { ActionBar, type ActionItem } from "./ActionBar";
import { SheetContext } from "./sheet";
import { useT } from "../i18n/I18n";

type Icon = ComponentType<{ size?: number; "aria-hidden"?: boolean | "true" }>;

export interface ShellProps {
  /** Top bar: a title, logo, links. */
  header?: ReactNode;
  /** Left column (an ActionBar and its panel, a CatalogBrowser...). */
  start?: ReactNode;
  /**
   * Name of the left column, such as "Filter". With a name, a phone keeps the map full screen and the column opens as
   * a sheet from a tab in a bar under the map, instead of stacking under it. Without one, it stacks under the map.
   */
  startLabel?: string;
  /** Icon of the left column's tab on phones. */
  startIcon?: Icon;
  /** Right column. */
  end?: ReactNode;
  /** Name of the right column: on phones it opens as a sheet (see `startLabel`). */
  endLabel?: string;
  /** Icon of the right column's tab on phones. */
  endIcon?: Icon;
  /** Strip under the main area (a TimeSlider, an AttributeTable...). */
  bottom?: ReactNode;
  /**
   * Name of the bottom strip: on phones it opens as a sheet (see `startLabel`). Leave it out for a short strip that
   * belongs with the map, such as a time slider.
   */
  bottomLabel?: string;
  /** Icon of the bottom strip's tab on phones. */
  bottomIcon?: Icon;
  /** A strip at the very bottom of the page, under everything else. */
  footer?: ReactNode;
  /** Fill the viewport (default) or the parent's height. */
  fill?: "viewport" | "parent";
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** Inline styles on the outer element. */
  style?: CSSProperties;
  /** The main area, usually a `<Map>`. */
  children?: ReactNode;
}

type Region = "start" | "bottom" | "end";

/**
 * The page frame for a map app: header, start and end columns around the map, an optional bottom strip and footer.
 * On phones the map keeps the screen: named columns and strips (`startLabel`, `endLabel`, `bottomLabel`) open as sheets
 * from a tab bar under the map, one at a time; unnamed ones stack under the map.
 */
export function Shell({
  header,
  start,
  startLabel,
  startIcon = PanelLeft,
  end,
  endLabel,
  endIcon = Info,
  bottom,
  bottomLabel,
  bottomIcon = Table2,
  footer,
  fill = "viewport",
  className,
  style,
  children,
}: ShellProps) {
  const t = useT();
  const narrow = useMediaQuery(NARROW_SCREEN);
  const [open, setOpen] = useState<Region | null>(null);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const returnTo = useRef<Region | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const sheets: ActionItem[] = [];
  if (start && startLabel) sheets.push({ id: "start", label: startLabel, icon: startIcon });
  if (bottom && bottomLabel) sheets.push({ id: "bottom", label: bottomLabel, icon: bottomIcon });
  if (end && endLabel) sheets.push({ id: "end", label: endLabel, icon: endIcon });
  const isSheet = (region: Region) => sheets.some((s) => s.id === region);

  // Phones have room for one sheet: tell the others when one opens, and close when another one does.
  useEffect(() => {
    if (!open) return;
    if (isNarrowScreen()) window.dispatchEvent(new CustomEvent(PHONE_SHEET_EVENT, { detail: id }));
    const onSheet = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) setOpen(null);
    };
    window.addEventListener(PHONE_SHEET_EVENT, onSheet);
    return () => window.removeEventListener(PHONE_SHEET_EVENT, onSheet);
  }, [open, id]);

  // An open sheet sits right on top of the tab bar, whatever its height (labels, safe area, text size).
  useEffect(() => {
    const el = bar.current;
    const host = root.current;
    if (!el || !host || typeof ResizeObserver === "undefined") return;
    // From the bottom of the screen to the top of the bar, so a safe-area inset under the bar counts too.
    const measure = () => host.style.setProperty("--rgl-sheetbar-h", `${Math.max(0, window.innerHeight - el.getBoundingClientRect().top)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [sheets.length, open]);

  // Focus goes into an opened sheet and back to its tab when it closes; Escape closes it.
  useEffect(() => {
    if (!narrow) return;
    if (open) {
      returnTo.current = open;
      root.current?.querySelector<HTMLButtonElement>(`.rgl-shell__${open} button[data-sheet-close]`)?.focus({ preventScroll: true });
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !e.defaultPrevented) setOpen(null);
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }
    if (returnTo.current) {
      const index = sheets.findIndex((s) => s.id === returnTo.current);
      returnTo.current = null;
      bar.current?.querySelectorAll<HTMLButtonElement>(".rgl-action")[index]?.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, narrow]);

  const region = (name: Region, label: string | undefined, content: ReactNode, Tag: "aside" | "div") => (
    <SheetRegion name={name} label={label} sheet={isSheet(name)} shown={open === name} narrow={narrow} onClose={() => setOpen(null)} Tag={Tag}>
      {content}
    </SheetRegion>
  );

  return (
    <div
      ref={root}
      className={["rgl-shell", `rgl-shell--${fill}`, sheets.length ? "rgl-shell--sheets" : "", className].filter(Boolean).join(" ")}
      style={style}
      data-sheet-open={open ?? undefined}
    >
      {header ? <header className="rgl-shell__header">{header}</header> : null}
      <div className="rgl-shell__body">
        {start ? region("start", startLabel, start, "aside") : null}
        <div className="rgl-shell__center">
          <main className="rgl-shell__main">{children}</main>
          {bottom ? region("bottom", bottomLabel, bottom, "div") : null}
        </div>
        {end ? region("end", endLabel, end, "aside") : null}
        {sheets.length ? (
          <div className="rgl-shell__sheetbar" ref={bar}>
            <ActionBar
              items={sheets}
              active={open}
              onChange={(next) => setOpen(next as Region | null)}
              orientation="horizontal"
              expandToggle={false}
              label={t("shell.panels")}
              primary={sheets.length}
            />
          </div>
        ) : null}
      </div>
      {footer ? <footer className="rgl-shell__footer">{footer}</footer> : null}
    </div>
  );
}

/** A Shell region; as a phone sheet it lends its close button to the first Panel or Tabs inside it (see `SheetContext`). */
function SheetRegion({
  name,
  label,
  sheet,
  shown,
  narrow,
  onClose,
  Tag,
  children,
}: {
  name: Region;
  label?: string;
  sheet: boolean;
  shown: boolean;
  narrow: boolean;
  onClose: () => void;
  Tag: "aside" | "div";
  children: ReactNode;
}) {
  const t = useT();
  const [owner, setOwner] = useState<string | null>(null);
  const claim = useCallback((id: string) => setOwner((o) => o ?? id), []);
  const release = useCallback((id: string) => setOwner((o) => (o === id ? null : o)), []);
  const value = useMemo(
    () => (sheet && label ? { label, active: narrow, owner, claim, release, close: onClose } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sheet, label, narrow, owner, claim, release],
  );
  return (
    <Tag
      className={[`rgl-shell__${name}`, sheet ? "rgl-shell__sheet" : ""].filter(Boolean).join(" ")}
      data-open={sheet && shown ? true : undefined}
      aria-label={sheet ? label : undefined}
      role={sheet && Tag === "div" ? "region" : undefined}
    >
      {sheet && !owner ? (
        <IconButton
          className="rgl-shell__sheetclose"
          size="sm"
          label={t("ui.closeName", { name: label! })}
          data-sheet-close=""
          icon={<X size={16} aria-hidden="true" />}
          onClick={onClose}
        />
      ) : null}
      <SheetContext.Provider value={value}>{children}</SheetContext.Provider>
    </Tag>
  );
}

export interface HeaderBarProps {
  /** The app's name, drawn as the page's `h1`. */
  title: ReactNode;
  /** A short line beside the title. */
  subtitle?: ReactNode;
  /** Logo or icon before the title. */
  logo?: ReactNode;
  /** Controls at the right end. */
  actions?: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** A simple app header for a Shell. The title is the page's h1. */
export function HeaderBar({ title, subtitle, logo, actions, className }: HeaderBarProps) {
  return (
    <div className={["rgl-headerbar", className].filter(Boolean).join(" ")}>
      {logo}
      <div className="rgl-headerbar__text">
        <h1 className="rgl-headerbar__title">{title}</h1>
        {subtitle ? <p className="rgl-headerbar__subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="rgl-headerbar__actions">{actions}</div> : null}
    </div>
  );
}
