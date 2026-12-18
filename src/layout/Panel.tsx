import { ChevronDown, X } from "lucide-react";
import { useId, useState, type ElementType, type HTMLAttributes, type ReactElement, type ReactNode } from "react";
import { IconButton } from "../ui/Button";
import { SheetContext, useSheetClose } from "./sheet";
import { useT } from "../i18n/I18n";

export interface PanelProps {
  /** The panel's title. With a heading the panel can fold. */
  heading?: ReactNode;
  /** Heading level. Default 2. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** A line under the heading. */
  description?: ReactNode;
  /** Buttons or other controls shown at the right of the header. */
  actions?: ReactNode;
  /** Show a close button that calls this. */
  onClose?: () => void;
  /** Let the reader fold the body away. */
  collapsible?: boolean;
  /** Start folded. Default false. */
  defaultCollapsed?: boolean;
  /** Pinned below the scrolling body. */
  footer?: ReactNode;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
  /** The panel's content. */
  children?: ReactNode;
}

/** A titled container with optional close and collapse, the building block of sidebars and tool panels. */
export function Panel({
  heading,
  headingLevel = 2,
  description,
  actions,
  onClose,
  collapsible,
  defaultCollapsed = false,
  footer,
  className,
  children,
}: PanelProps) {
  const t = useT();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const bodyId = useId();
  const headingId = useId();
  const Heading = `h${headingLevel}` as ElementType;
  // In a phone sheet, the first panel shows the sheet's close button in its own header.
  const sheet = useSheetClose();
  const close = onClose ?? sheet?.close;
  const closeLabel = onClose || !sheet ? t("panel.close") : t("ui.closeName", { name: sheet.label });
  const showHeader = heading || actions || close;
  return (
    <section className={["rgl-panel rgl-panel--framed", className].filter(Boolean).join(" ")} data-collapsed={collapsed || undefined}>
      {showHeader ? (
        <header className="rgl-panel__header">
          <div className="rgl-panel__heading">
            {heading ? (
              <Heading className="rgl-panel__title" id={headingId}>
                {collapsible ? (
                  <button type="button" className="rgl-panel__toggle" aria-expanded={!collapsed} aria-controls={bodyId} onClick={() => setCollapsed((c) => !c)}>
                    <ChevronDown aria-hidden="true" size={16} className="rgl-panel__chevron" />
                    {heading}
                  </button>
                ) : (
                  heading
                )}
              </Heading>
            ) : null}
            {description && !collapsed ? <p className="rgl-muted rgl-panel__description">{description}</p> : null}
          </div>
          {actions}
          {close ? <IconButton label={closeLabel} data-sheet-close="" icon={<X aria-hidden="true" size={18} />} onClick={close} /> : null}
        </header>
      ) : null}
      {/* Focusable so keyboard users can scroll a long panel. */}
      <div
        id={bodyId}
        className="rgl-panel__body"
        hidden={collapsed}
        tabIndex={0}
        role="region"
        aria-labelledby={heading ? headingId : undefined}
        aria-label={heading ? undefined : t("panel.label")}
      >
        {/* Panels inside this one never take the sheet's close button. */}
        <SheetContext.Provider value={null}>{children}</SheetContext.Provider>
      </div>
      {footer && !collapsed ? <footer className="rgl-panel__footer">{footer}</footer> : null}
    </section>
  );
}

export interface PanelBoxProps extends HTMLAttributes<HTMLElement> {
  /** The element: `div` (default), `article`, `section` or `fieldset` (a group of controls with a legend) or `figure` (a chart with its caption). */
  as?: "div" | "article" | "section" | "fieldset" | "figure";
}

/**
 * The panel's plain box (background, border, padding, type) without a header: the root of a tool or a widget that can
 * stand on its own on a page and drops its frame inside a framed `Panel`, an overlay card or tabs.
 */
export function PanelBox({ as: Root = "div", className, children, ...rest }: PanelBoxProps): ReactElement {
  return (
    <Root className={["rgl-panel", className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </Root>
  );
}
