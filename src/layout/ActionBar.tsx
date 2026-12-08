import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { useState, type ComponentType, type ReactNode } from "react";
import { Panel } from "./Panel";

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
  disabled?: boolean;
}

export interface ActionBarProps {
  items: ActionItem[];
  /** Id of the active action. */
  active?: string | null;
  onChange?: (id: string | null) => void;
  /** Show text labels next to icons. */
  expanded?: boolean;
  /** Show a button that toggles `expanded`. Default true. */
  expandToggle?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  label?: string;
  orientation?: "vertical" | "horizontal";
}

/** A toolbar of icon actions, like a widget controller: each opens a panel or runs a command. */
export function ActionBar({
  items,
  active,
  onChange,
  expanded = false,
  expandToggle = true,
  onExpandedChange,
  label = "Tools",
  orientation = "vertical",
}: ActionBarProps) {
  return (
    <nav className={`rgl-actionbar rgl-actionbar--${orientation}`} data-expanded={expanded || undefined} aria-label={label}>
      <ul className="rgl-actionbar__list">
        {items.map((item) => {
          const Icon = item.icon;
          const pressed = active === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                className="rgl-action"
                aria-pressed={item.onSelect ? undefined : pressed}
                disabled={item.disabled}
                title={expanded ? undefined : item.label}
                onClick={() => (item.onSelect ? item.onSelect() : onChange?.(pressed ? null : item.id))}
              >
                <Icon size={20} aria-hidden="true" />
                <span className={expanded ? "rgl-action__label" : "rgl-visually-hidden"}>{item.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {expandToggle && orientation === "vertical" ? (
        <button
          type="button"
          className="rgl-action rgl-action--toggle"
          aria-pressed={expanded}
          onClick={() => onExpandedChange?.(!expanded)}
          title={expanded ? undefined : "Show labels"}
        >
          {expanded ? <ChevronsLeft size={20} aria-hidden="true" /> : <ChevronsRight size={20} aria-hidden="true" />}
          <span className={expanded ? "rgl-action__label" : "rgl-visually-hidden"}>{expanded ? "Hide labels" : "Show labels"}</span>
        </button>
      ) : null}
    </nav>
  );
}

export interface ActionPanelsProps {
  items: ActionItem[];
  /** Action open at start. Default: the first. Pass null for none. */
  defaultActive?: string | null;
  label?: string;
  className?: string;
}

/** An ActionBar with the active action's content in a panel beside it. */
export function ActionPanels({ items, defaultActive, label, className }: ActionPanelsProps) {
  const [active, setActive] = useState<string | null>(defaultActive === undefined ? (items.find((i) => i.content)?.id ?? null) : defaultActive);
  const [expanded, setExpanded] = useState(false);
  const current = items.find((i) => i.id === active && i.content);
  return (
    <div className={["rgl-actionpanels", className].filter(Boolean).join(" ")} data-open={current ? true : undefined}>
      <ActionBar items={items} active={active} onChange={setActive} expanded={expanded} onExpandedChange={setExpanded} label={label} />
      {current ? (
        <Panel heading={current.label} description={current.description} onClose={() => setActive(null)} className="rgl-actionpanels__panel">
          {current.content}
        </Panel>
      ) : null}
    </div>
  );
}
