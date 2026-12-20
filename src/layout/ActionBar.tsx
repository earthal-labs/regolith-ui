import { ChevronsLeft, ChevronsRight, Ellipsis } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { safeHref } from "../catalog/url";
import { isNarrowScreen as narrowScreen } from "../ui/media";
import { PHONE_SHEET_EVENT } from "../ui/phoneSheet";
import { Panel } from "./Panel";
import { useT } from "../i18n/I18n";

export interface ActionItem {
  id: string;
  label: string;
  /** An icon component, e.g. from lucide-react. */
  icon: ComponentType<{ size?: number; "aria-hidden"?: boolean | "true" }>;
  /** Panel content shown when the action is active (ActionPanels). */
  content?: ReactNode;
  /** One line under the panel heading. */
  description?: ReactNode;
  /** Called on click instead of opening a panel. */
  onSelect?: () => void;
  /** Makes the action a link to another page (Edit, Open in Map), instead of a button that opens a panel. */
  href?: string;
  disabled?: boolean;
  /** Items with the same group sit together; a thin line separates one group from the next (wide screens). */
  group?: string;
  /** Pin to the bottom of a vertical bar (Save, Download), apart from the tools above. */
  end?: boolean;
}

export interface ActionBarProps {
  /** The actions, top to bottom (or left to right): an id, a label and an icon each. */
  items: ActionItem[];
  /** Id of the active action. */
  active?: string | null;
  /** Called with the chosen action's id, or null when the active one is pressed again to close it. */
  onChange?: (id: string | null) => void;
  /** Show text labels next to icons. */
  expanded?: boolean;
  /** Show a button that toggles `expanded`. Default true. */
  expandToggle?: boolean;
  /** Called when the expand button is pressed; keep `expanded` in your state. */
  onExpandedChange?: (expanded: boolean) => void;
  /** The bar's name for screen readers. Default "Tools". */
  label?: string;
  /** A vertical rail beside the map (default) or a horizontal strip. */
  orientation?: "vertical" | "horizontal";
  /**
   * On narrow screens, show only the first `primary` actions in the bar and put the rest behind a "More" button.
   * Default 4. Wide screens show every action.
   */
  primary?: number;
}

/** The id ActionBar passes to `onChange` for its "More" button (narrow screens). */
export const MORE_ID = "rgl:more";

/** A toolbar of icon actions, like a widget controller: each opens a panel or runs a command. */
export function ActionBar({
  items,
  active,
  onChange,
  expanded = false,
  expandToggle = true,
  onExpandedChange,
  label: labelGiven,
  orientation = "vertical",
  primary = 4,
}: ActionBarProps) {
  const t = useT();
  const label = labelGiven ?? t("actions.label");
  const overflow = items.length > primary + 1 ? items.slice(primary) : [];
  const moreOpen = active === MORE_ID || overflow.some((i) => i.id === active);
  return (
    <nav className={`rgl-actionbar rgl-actionbar--${orientation}`} data-expanded={expanded || undefined} aria-label={label}>
      <ul className="rgl-actionbar__list">
        {items.map((item, index) => {
          const Icon = item.icon;
          const pressed = active === item.id;
          const prev = items[index - 1];
          // The first item pinned to the end starts the bottom group; a new group gets a line above it.
          const startsEnd = !!item.end && !prev?.end;
          const startsGroup = !!prev && !startsEnd && (item.group ?? "") !== (prev.group ?? "");
          const extra = overflow.length && index >= primary;
          // An address that can't be a link (javascript: and the like) leaves the action switched off.
          const href = item.disabled ? undefined : safeHref(item.href);
          return (
            <Fragment key={item.id}>
              {startsGroup ? <li className={["rgl-actionbar__sep", extra ? "rgl-actionbar__extra" : ""].filter(Boolean).join(" ")} aria-hidden="true" /> : null}
              <li className={[extra ? "rgl-actionbar__extra" : "", startsEnd ? "rgl-actionbar__end" : ""].filter(Boolean).join(" ") || undefined}>
                {href ? (
                  <a className="rgl-action" href={href} title={expanded ? undefined : item.label}>
                    <Icon size={20} aria-hidden="true" />
                    <span className={expanded ? "rgl-action__label" : "rgl-visually-hidden rgl-action__tab"}>{item.label}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    className="rgl-action"
                    aria-pressed={item.onSelect || item.href ? undefined : pressed}
                    disabled={item.disabled || !!item.href}
                    title={expanded ? undefined : item.label}
                    onClick={() => (item.onSelect ? item.onSelect() : onChange?.(pressed ? null : item.id))}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span className={expanded ? "rgl-action__label" : "rgl-visually-hidden rgl-action__tab"}>{item.label}</span>
                  </button>
                )}
              </li>
            </Fragment>
          );
        })}
        {overflow.length ? (
          <li className="rgl-actionbar__more">
            <button
              type="button"
              className="rgl-action"
              aria-pressed={moreOpen}
              title={expanded ? undefined : t("actions.more")}
              onClick={() => onChange?.(moreOpen ? null : MORE_ID)}
            >
              <Ellipsis size={20} aria-hidden="true" />
              <span className={expanded ? "rgl-action__label" : "rgl-visually-hidden rgl-action__tab"}>{t("actions.more")}</span>
            </button>
          </li>
        ) : null}
      </ul>
      {expandToggle && orientation === "vertical" ? (
        <button
          type="button"
          className="rgl-action rgl-action--toggle"
          aria-pressed={expanded}
          onClick={() => onExpandedChange?.(!expanded)}
          title={expanded ? undefined : t("actions.showLabels")}
        >
          {expanded ? (
            <ChevronsLeft size={20} aria-hidden="true" className="rgl-mirror" />
          ) : (
            <ChevronsRight size={20} aria-hidden="true" className="rgl-mirror" />
          )}
          <span className={expanded ? "rgl-action__label" : "rgl-visually-hidden rgl-action__tab"}>
            {expanded ? t("actions.hideLabels") : t("actions.showLabels")}
          </span>
        </button>
      ) : null}
    </nav>
  );
}

export interface ActionPanelsProps {
  /** The actions and the panel each opens. */
  items: ActionItem[];
  /** Action open at start. Default: the first. Pass null for none. */
  defaultActive?: string | null;
  /** The bar's name for screen readers. Default "Tools". */
  label?: string;
  /** Actions shown in the bar on narrow screens; the rest go behind "More". Default 4. */
  primary?: number;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** An ActionBar with the active action's content in a panel beside it. */
export function ActionPanels({ items, defaultActive, label, primary = 4, className }: ActionPanelsProps) {
  const t = useT();
  // On a phone the map comes first: start with every panel closed unless one is asked for.
  const [active, setActive] = useState<string | null>(() =>
    defaultActive !== undefined ? defaultActive : narrowScreen() ? null : (items.find((i) => i.content)?.id ?? null),
  );
  const [expanded, setExpanded] = useState(false);
  // Phones have room for one sheet: a panel and the map's feature sheet close each other (see PHONE_SHEET_EVENT).
  useEffect(() => {
    const onSheet = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "panel" && narrowScreen()) setActive(null);
    };
    window.addEventListener(PHONE_SHEET_EVENT, onSheet);
    return () => window.removeEventListener(PHONE_SHEET_EVENT, onSheet);
  }, []);
  useEffect(() => {
    if (active && narrowScreen()) window.dispatchEvent(new CustomEvent(PHONE_SHEET_EVENT, { detail: "panel" }));
  }, [active]);
  const current = items.find((i) => i.id === active && i.content);
  const overflow = items.length > primary + 1 ? items.slice(primary) : [];
  const more =
    active === MORE_ID ? (
      <Panel heading={t("actions.more")} onClose={() => setActive(null)} className="rgl-actionpanels__panel">
        <ul className="rgl-morelist">
          {overflow.map((item) => {
            const Icon = item.icon;
            const href = item.disabled ? undefined : safeHref(item.href);
            return (
              <li key={item.id}>
                {href ? (
                  <a className="rgl-action" href={href}>
                    <Icon size={20} aria-hidden="true" />
                    <span className="rgl-action__label">{item.label}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    className="rgl-action"
                    disabled={item.disabled || !!item.href}
                    onClick={() => (item.onSelect ? (setActive(null), item.onSelect()) : setActive(item.id))}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span className="rgl-action__label">{item.label}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    ) : null;
  // On a phone the open panel sits right on top of the tab bar, whatever the bar's height (labels, safe area, text size).
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = root.current;
    const bar = host?.querySelector<HTMLElement>(":scope > .rgl-actionbar");
    if (!host || !bar || typeof ResizeObserver === "undefined") return;
    // From the bottom of the screen to the top of the bar, so a safe-area inset under the bar counts too.
    const measure = () => host.style.setProperty("--rgl-sheetbar-h", `${Math.max(0, window.innerHeight - bar.getBoundingClientRect().top)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active]);
  return (
    <div ref={root} className={["rgl-actionpanels", className].filter(Boolean).join(" ")} data-open={current || more ? true : undefined}>
      <ActionBar items={items} active={active} onChange={setActive} expanded={expanded} onExpandedChange={setExpanded} label={label} primary={primary} />
      {current ? (
        <Panel heading={current.label} description={current.description} onClose={() => setActive(null)} className="rgl-actionpanels__panel">
          {current.content}
        </Panel>
      ) : (
        more
      )}
    </div>
  );
}

/**
 * Holds the place of an ActionPanels that is still waiting for its tool list (a catalog that hasn't loaded): the bar's
 * width, or its height on a phone, and on wide screens the panel that will open, so the map beside it doesn't jump
 * sideways when the tools arrive.
 */
export function ActionPanelsPlaceholder({ panel = true }: { panel?: boolean }) {
  return (
    <div className="rgl-actionpanels rgl-actionpanels--pending" aria-hidden="true">
      <div className="rgl-actionbar rgl-actionbar--vertical" />
      {panel && !narrowScreen() ? <div className="rgl-panel rgl-panel--framed rgl-actionpanels__panel" /> : null}
    </div>
  );
}
