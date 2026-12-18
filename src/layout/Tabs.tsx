import { X } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { IconButton } from "../ui/Button";
import { SheetContext, useSheetClose } from "./sheet";
import { useT } from "../i18n/I18n";

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

export interface TabsProps {
  /** The tabs: an id, a label and the content each shows. */
  tabs: TabItem[];
  /** The id of the tab open at start. Default: the first. */
  defaultTab?: string;
  /** Accessible name for the tab list. */
  label: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Tabs with arrow-key navigation (WAI-ARIA tabs pattern, automatic activation). */
export function Tabs({ tabs, defaultTab, label, className }: TabsProps) {
  const t = useT();
  const [active, setActive] = useState(defaultTab ?? tabs[0]?.id);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // In a phone sheet, the tab row carries the sheet's close button.
  const sheet = useSheetClose();

  const onKey = (e: KeyboardEvent, i: number) => {
    const last = tabs.length - 1;
    // The arrow that points along the row moves on: the left one where the page reads right to left.
    const rtl = e.currentTarget.closest("[dir]")?.getAttribute("dir") === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const next = e.key === forward ? (i === last ? 0 : i + 1) : e.key === back ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(tabs[next]!.id);
    refs.current[next]?.focus();
  };

  return (
    <div className={["rgl-tabs", sheet ? "rgl-tabs--closable" : "", className].filter(Boolean).join(" ")}>
      <div role="tablist" aria-label={label} className="rgl-tabs__list">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`${base}-panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            className="rgl-tabs__tab"
            onClick={() => setActive(tab.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {sheet ? (
        <IconButton
          className="rgl-tabs__close"
          label={t("ui.closeName", { name: sheet.label })}
          data-sheet-close=""
          icon={<X aria-hidden="true" size={18} />}
          onClick={sheet.close}
        />
      ) : null}
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${base}-panel-${tab.id}`}
          aria-labelledby={`${base}-tab-${tab.id}`}
          hidden={active !== tab.id}
          tabIndex={0}
          className="rgl-tabs__panel"
        >
          <SheetContext.Provider value={null}>{active === tab.id ? tab.content : null}</SheetContext.Provider>
        </div>
      ))}
    </div>
  );
}
